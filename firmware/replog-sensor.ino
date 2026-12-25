/*
  Rep Log sensor — ESP32 + MPU6050 (+ optional EMG muscle sensor)
  Streams motion (and muscle activation) to the Rep Log app over Bluetooth Low Energy at 50 Hz.
  The app counts reps, measures bar speed and range of motion, and shows muscle activation.

  Board: any ESP32 dev board (ESP32-WROOM / DevKit V1). Arduino IDE: install "esp32" by Espressif
  (Boards Manager), pick "ESP32 Dev Module", upload. No extra libraries needed.

  Wiring
    MPU6050  VCC → 3V3   GND → GND   SDA → GPIO21   SCL → GPIO22
    EMG      +   → 3V3   −   → GND   SIG → GPIO34   (MyoWare 2.0: use ENV for "Envelope", or RAW for "Raw")
  Power: a USB power bank or a 3.7 V LiPo with a charger board. Never use the EMG sensor while the
  board is plugged into a wall charger or a laptop on mains power: electrodes are on your skin.
*/
#include <Wire.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>

#define SDA_PIN 21
#define SCL_PIN 22
#define EMG_PIN 34
#define LED_PIN 2
#define MPU_ADDR 0x68

static const char *SERVICE_UUID = "7e1a0001-5a1d-4c0e-9b6a-7265706c6f67";
static const char *DATA_UUID    = "7e1a0002-5a1d-4c0e-9b6a-7265706c6f67";

BLECharacteristic *dataChar = nullptr;
volatile bool connected = false;
uint16_t seq = 0;

// EMG: sampled at 1 kHz; envelope = smoothed level, rms = 20 ms RMS of the signal around its mean
float emgMean = 0, emgEnv = 0, emgSq = 0; uint16_t emgN = 0, emgRms = 0;
uint32_t lastEmgUs = 0, lastSendMs = 0;

class ConnCb : public BLEServerCallbacks {
  void onConnect(BLEServer *) override { connected = true; digitalWrite(LED_PIN, HIGH); }
  void onDisconnect(BLEServer *s) override { connected = false; digitalWrite(LED_PIN, LOW); delay(50); s->getAdvertising()->start(); }
};

void mpuWrite(uint8_t reg, uint8_t val) { Wire.beginTransmission(MPU_ADDR); Wire.write(reg); Wire.write(val); Wire.endTransmission(); }

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(115200);
  Wire.begin(SDA_PIN, SCL_PIN, 400000);
  mpuWrite(0x6B, 0x00);  // wake up
  mpuWrite(0x1A, 0x03);  // low-pass filter ~44 Hz
  mpuWrite(0x1B, 0x08);  // gyro ±500 °/s  → 65.5 LSB per °/s
  mpuWrite(0x1C, 0x10);  // accel ±8 g     → 4096 LSB per g
  analogReadResolution(12);
  analogSetPinAttenuation(EMG_PIN, ADC_11db);

  char name[16]; uint64_t mac = ESP.getEfuseMac();
  snprintf(name, sizeof(name), "RepLog-%04X", (uint16_t)(mac >> 32));
  BLEDevice::init(name);
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ConnCb());
  BLEService *svc = server->createService(SERVICE_UUID);
  dataChar = svc->createCharacteristic(DATA_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  dataChar->addDescriptor(new BLE2902());
  svc->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.printf("%s ready\n", name);
}

void loop() {
  uint32_t us = micros();
  if (us - lastEmgUs >= 1000) {           // 1 kHz EMG sampling
    lastEmgUs = us;
    float x = analogRead(EMG_PIN);
    emgMean += (x - emgMean) * 0.002f;      // slow mean (DC level)
    emgEnv  += (x - emgEnv) * 0.02f;        // envelope (for MyoWare ENV output)
    float hp = x - emgMean; emgSq += hp * hp;
    if (++emgN >= 20) { emgRms = (uint16_t)sqrtf(emgSq / emgN); emgSq = 0; emgN = 0; }
  }
  uint32_t ms = millis();
  if (ms - lastSendMs >= 20) {             // 50 Hz motion packets
    lastSendMs = ms;
    Wire.beginTransmission(MPU_ADDR); Wire.write(0x3B); Wire.endTransmission(false);
    Wire.requestFrom((uint8_t)MPU_ADDR, (uint8_t)14);
    int16_t v[7];
    for (int i = 0; i < 7; i++) { uint8_t hi = Wire.read(); uint8_t lo = Wire.read(); v[i] = (int16_t)((hi << 8) | lo); }
    // packet: u16 seq, i16 ax ay az, i16 gx gy gz, u16 envelope, u16 rms (little-endian, 18 bytes)
    uint8_t p[18]; int o = 0;
    auto put16 = [&](uint16_t x) { p[o++] = x & 0xFF; p[o++] = x >> 8; };
    put16(seq++);
    put16((uint16_t)v[0]); put16((uint16_t)v[1]); put16((uint16_t)v[2]);   // accel (v[3] is temperature)
    put16((uint16_t)v[4]); put16((uint16_t)v[5]); put16((uint16_t)v[6]);   // gyro
    put16((uint16_t)emgEnv); put16(emgRms);
    if (connected) { dataChar->setValue(p, sizeof(p)); dataChar->notify(); }
  }
}
