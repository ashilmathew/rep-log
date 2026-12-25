"""Run with: python -m unittest test_api"""
import os
import tempfile
import time
import unittest

TMP = tempfile.mkdtemp()
os.environ['REPLOG_DB'] = os.path.join(TMP, 'test.sqlite3')
os.environ['REPLOG_BACKUPS'] = os.path.join(TMP, 'backups')
os.environ['REPLOG_ORIGINS'] = 'https://app.example.com'
os.environ['REPLOG_MAX_USERS'] = '50'

import flask_app as api  # noqa: E402

PASSWORD = 'correct horse battery'


class ApiTests(unittest.TestCase):
    count = 0

    def setUp(self):
        self.http = api.app.test_client()
        ApiTests.count += 1
        self.ip = f'10.0.0.{ApiTests.count}'
        self.name = f'user{ApiTests.count}'
        self.token = self.post('/api/register', {'username': self.name, 'password': PASSWORD}).get_json()['token']

    def headers(self, token=None):
        out = {'X-Real-IP': self.ip}
        if token:
            out['Authorization'] = 'Bearer ' + token
        return out

    def post(self, path, body, token=None):
        return self.http.post(path, json=body, headers=self.headers(token))

    def get(self, path, token=None):
        return self.http.get(path, headers=self.headers(token))

    def save(self, token, reps, updated, doc='2026-01-01'):
        return self.post('/api/batch', {'ops': [{'kind': 's', 'id': doc, 'data': {'reps': reps}, 'updatedAt': updated}]}, token)

    def saved(self, token):
        return self.get('/api/export', token).get_json()['docs']

    def test_data_needs_a_sign_in(self):
        for path in ('/api/sync', '/api/export', '/api/me', '/api/sessions'):
            self.assertEqual(self.get(path).status_code, 401, path)
            self.assertEqual(self.get(path, 'wrong-token').status_code, 401, path)

    def test_newer_edit_wins(self):
        self.save(self.token, 10, 2000)
        self.save(self.token, 5, 1000)
        self.assertEqual(self.saved(self.token)[0]['data'], {'reps': 10})
        self.save(self.token, 12, 3000)
        self.assertEqual(self.saved(self.token)[0]['data'], {'reps': 12})

    def test_users_cannot_see_each_other(self):
        self.save(self.token, 10, 1000)
        other = self.post('/api/register', {'username': self.name + 'b', 'password': PASSWORD}).get_json()['token']
        self.assertEqual(self.saved(other), [])
        self.save(other, 99, 9000)
        self.assertEqual(self.saved(self.token)[0]['data'], {'reps': 10})

    def test_deleted_entry_reaches_other_devices(self):
        self.save(self.token, 10, 1000)
        self.post('/api/batch', {'ops': [{'kind': 's', 'id': '2026-01-01', 'updatedAt': 2000, 'deleted': True}]}, self.token)
        self.assertEqual(self.saved(self.token), [])
        self.assertTrue(self.get('/api/sync?since=0', self.token).get_json()['docs'][0]['deleted'])

    def test_repeated_wrong_passwords_are_locked_out(self):
        for _ in range(5):
            self.assertEqual(self.post('/api/login', {'username': self.name, 'password': 'nope'}).status_code, 401)
        self.assertEqual(self.post('/api/login', {'username': self.name, 'password': PASSWORD}).status_code, 429)

    def test_weak_passwords_are_refused(self):
        for password in ('short', 'password123', self.name + 'c-gym-log'):
            self.assertEqual(self.post('/api/register', {'username': self.name + 'c', 'password': password}).status_code, 400)

    def test_password_change_signs_out_other_devices(self):
        other = self.post('/api/login', {'username': self.name, 'password': PASSWORD}).get_json()['token']
        self.assertEqual(self.post('/api/password', {'password': PASSWORD, 'new_password': 'another long phrase'}, self.token).status_code, 200)
        self.assertEqual(self.get('/api/me', other).status_code, 401)

    def test_two_step_code(self):
        setup = self.post('/api/2fa/setup', {'password': PASSWORD}, self.token).get_json()
        secret = setup['secret'].replace(' ', '')
        step = int(time.time() // 30)
        enabled = self.post('/api/2fa/enable', {'code': api.totp_at(secret, step), 'password': PASSWORD}, self.token)
        self.assertEqual(enabled.status_code, 200, enabled.get_json())
        reply = self.post('/api/login', {'username': self.name, 'password': PASSWORD})
        self.assertEqual(reply.status_code, 401)
        self.assertTrue(reply.get_json()['otp_required'])
        body = {'username': self.name, 'password': PASSWORD, 'otp': api.totp_at(secret, step + 1)}
        self.assertEqual(self.post('/api/login', body).status_code, 200)
        self.assertEqual(self.post('/api/login', body).status_code, 401, 'a code must work only once')

    def test_owner_tools_are_closed_to_others(self):
        other = self.post('/api/register', {'username': self.name + 'x', 'password': PASSWORD}).get_json()['token']
        for path in ('/api/admin/users', '/api/admin/backups'):
            self.assertEqual(self.get(path, other).status_code, 403, path)

    def test_only_listed_sites_can_call_the_api(self):
        good = self.http.get('/api/health', headers={'Origin': 'https://app.example.com'})
        bad = self.http.get('/api/health', headers={'Origin': 'https://evil.example.com'})
        self.assertEqual(good.headers['Access-Control-Allow-Origin'], 'https://app.example.com')
        self.assertNotIn('Access-Control-Allow-Origin', bad.headers)


if __name__ == '__main__':
    unittest.main()
