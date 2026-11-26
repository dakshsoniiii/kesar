/*
  =============================================================================
  HUMAN PLANT INTERACTION DEVICE (HPI) — EMBEDDED ESP32 FIRMWARE
  FIRMWARE VERSION: HPI-2E-v2.1.0
  MODE: TWO-ELECTRODE EXPERIMENTAL (RA AND LA INPUTS ONLY)
  B.Tech Electronics Engineering — Medi-Caps University, Indore

  Target Microcontroller: ESP32 DevKit V1 (ESP-WROOM-32)
  Analog Front-End: CJMCU-8232 V502 (AD8232 Bio-Signal Amplifier)
  Electrode Mode: TWO-ELECTRODE EXPERIMENTAL — RA (+IN) & LA (-IN) ONLY
    - RL electrode is NOT connected or used as a measured input.
    - Firmware acquires ONLY AD8232 OUTPUT on GPIO34 (ADC1_CH6).
    - Single-sample coherent ADC acquisition: rawAdc is sampled ONCE via
      analogRead(GPIO34), and adc_mv is converted mathematically from that
      exact same rawAdc sample (never a separate analogReadMilliVolts() call).
    - Preserves genuine raw ADC (0-4095) and voltage readings without replacing
      zeros, fabricating voltages, or applying firmware double-filtering.

  IMPORTANT HARDWARE, ADC & LEAD-OFF LIMITATIONS:
    1. ESP32 ADC1 Dead Zone (~0 - 142 mV at 11 dB attenuation):
       Original ESP32 SAR ADC quantizes analog inputs below ~142 mV as raw=0,
       while factory eFuse line-fitting calibration maps raw=0 to ~142 mV.
       If AD8232 OUTPUT sits near GND (< 142 mV) instead of ~1650 mV mid-rail,
       rawAdc stays clipped at 0 while calibrated mV reads ~142 mV.
    2. Firmware CANNOT and DOES NOT disable the AD8232 internal RLD amplifier.
       Firmware DOES NOT modify the physical RLD circuit through any GPIO pin.
       (GPIO27 controls ONLY AD8232 SDN chip-enable: HIGH = Active.)
    3. Two-Electrode LO+/LO- Audit:
       Standard 3-electrode AD8232 lead-off logic (LOW = electrodes good) is
       NOT valid when RL is disconnected without required 10 MOhm REFOUT
       bias resistors on RA (+IN) and LA (-IN).
  =============================================================================
*/

#include <Arduino.h>

#if __has_include("esp_adc/adc_cali.h") && __has_include("esp_adc/adc_cali_scheme.h")
  #include "esp_adc/adc_cali.h"
  #include "esp_adc/adc_cali_scheme.h"
  #define HPI_HAS_IDF5_ADC_CALI 1
#elif __has_include("esp_adc_cal.h")
  #include "esp_adc_cal.h"
  #define HPI_HAS_IDF4_ADC_CAL 1
#endif

// --- FIRMWARE & MODE IDENTIFICATION ---
#define HPI_FIRMWARE_VERSION   "HPI-2E-v2.1.0"
#define ACQUISITION_MODE_LABEL "TWO-ELECTRODE EXPERIMENTAL"
#define ELECTRODE_CONFIG       "RA (+IN) & LA (-IN) ONLY; RL DISCONNECTED"

// --- PIN DEFINITIONS (VERIFIED ESP32 DEVKIT V1 + AD8232) ---
#define PIN_ADC_INPUT         34    // ESP32 ADC1_CH6 (input-only RTC GPIO34) -> AD8232 OUTPUT
#define PIN_LEADS_OFF_MINUS   25    // AD8232 LO- comparator output (LA lead-off)
#define PIN_LEADS_OFF_PLUS    26    // AD8232 LO+ comparator output (RA lead-off)
#define PIN_SHUTDOWN_SDN      27    // AD8232 SDN pin (HIGH = Active; does NOT modify RLD circuit)
#define PIN_STATUS_LED         2    // ESP32 On-board blue indicator LED

// --- SAMPLING CONSTANTS ---
#define SAMPLING_FREQ_HZ      200   // 200 samples per second
#define TIMER_PERIOD_US       (1000000 / SAMPLING_FREQ_HZ) // 5000 microseconds
#define DIAG_INTERVAL_SAMPLES (SAMPLING_FREQ_HZ * 5)       // Every 5 seconds (1000 samples)

// --- SINGLE-SAMPLE ADC CALIBRATION STATE ---
#if defined(HPI_HAS_IDF5_ADC_CALI)
static adc_cali_handle_t hpiAdcCaliHandle = NULL;
static bool hpiAdcCaliReady = false;
static const char* hpiAdcCaliMethod = "LINEAR_3V3_FALLBACK";
#elif defined(HPI_HAS_IDF4_ADC_CAL)
static esp_adc_cal_characteristics_t hpiAdcChars;
static bool hpiAdcCaliReady = false;
static const char* hpiAdcCaliMethod = "LINEAR_3V3_FALLBACK";
#else
static bool hpiAdcCaliReady = false;
static const char* hpiAdcCaliMethod = "LINEAR_3V3_FALLBACK";
#endif

// --- GLOBAL VOLATILE SAMPLING VARIABLES ---
hw_timer_t *timer = NULL;
portMUX_TYPE timerMux = portMUX_INITIALIZER_UNLOCKED;
volatile bool sampleReady = false;
volatile uint32_t sampleCounter = 0;

// --- ADC DIAGNOSTIC COUNTERS ---
uint16_t diagMinAdc = 4095;
uint16_t diagMaxAdc = 0;
uint64_t diagAdcSum = 0;
uint32_t diagSamples = 0;
uint32_t diagZeroCount = 0;
uint32_t diagMax4095Count = 0;
uint32_t diagLeadsOffCount = 0;

void IRAM_ATTR onTimer() {
  portENTER_CRITICAL_ISR(&timerMux);
  sampleReady = true;
  sampleCounter++;
  portEXIT_CRITICAL_ISR(&timerMux);
}

void resetDiagnostics() {
  diagMinAdc = 4095;
  diagMaxAdc = 0;
  diagAdcSum = 0;
  diagSamples = 0;
  diagZeroCount = 0;
  diagMax4095Count = 0;
  diagLeadsOffCount = 0;
}

void initSingleSampleAdcCalibration() {
#if defined(HPI_HAS_IDF5_ADC_CALI)
  #ifdef ADC_ATTEN_DB_12
    const adc_atten_t atten = ADC_ATTEN_DB_12;
  #else
    const adc_atten_t atten = ADC_ATTEN_DB_11;
  #endif
  #if defined(ADC_CALI_SCHEME_CURVE_FITTING_SUPPORTED) && ADC_CALI_SCHEME_CURVE_FITTING_SUPPORTED
    adc_cali_curve_fitting_config_t caliCfg = {};
    caliCfg.unit_id = ADC_UNIT_1;
    caliCfg.chan = ADC_CHANNEL_6; // GPIO34 = ADC1_CH6
    caliCfg.atten = atten;
    caliCfg.bitwidth = ADC_BITWIDTH_12;
    if (adc_cali_create_scheme_curve_fitting(&caliCfg, &hpiAdcCaliHandle) == ESP_OK) {
      hpiAdcCaliReady = true;
      hpiAdcCaliMethod = "IDF5_CURVE_FITTING";
    }
  #elif defined(ADC_CALI_SCHEME_LINE_FITTING_SUPPORTED) && ADC_CALI_SCHEME_LINE_FITTING_SUPPORTED
    adc_cali_line_fitting_config_t caliCfg = {};
    caliCfg.unit_id = ADC_UNIT_1;
    caliCfg.atten = atten;
    caliCfg.bitwidth = ADC_BITWIDTH_12;
    if (adc_cali_create_scheme_line_fitting(&caliCfg, &hpiAdcCaliHandle) == ESP_OK) {
      hpiAdcCaliReady = true;
      hpiAdcCaliMethod = "IDF5_LINE_FITTING";
    }
  #endif
#elif defined(HPI_HAS_IDF4_ADC_CAL)
  esp_adc_cal_characterize(ADC_UNIT_1, ADC_ATTEN_DB_11, ADC_WIDTH_BIT_12, 1100, &hpiAdcChars);
  hpiAdcCaliReady = true;
  hpiAdcCaliMethod = "IDF4_ESP_ADC_CAL";
#endif
}

// Converts the EXACT rawAdc reading (already captured once from GPIO34) into mV
// without performing a second ADC hardware sample.
float convertSingleSampleRawToMv(uint16_t rawAdc) {
#if defined(HPI_HAS_IDF5_ADC_CALI)
  if (hpiAdcCaliReady && hpiAdcCaliHandle != NULL) {
    int mvOut = 0;
    if (adc_cali_raw_to_voltage(hpiAdcCaliHandle, (int)rawAdc, &mvOut) == ESP_OK) {
      return (float)mvOut;
    }
  }
#elif defined(HPI_HAS_IDF4_ADC_CAL)
  if (hpiAdcCaliReady) {
    return (float)esp_adc_cal_raw_to_voltage((uint32_t)rawAdc, &hpiAdcChars);
  }
#endif
  return ((float)rawAdc * 3300.0f) / 4095.0f;
}

void printFirmwareInfoBanner() {
  Serial.println(F("=================================================="));
  Serial.println(F("HPI PLANT INTELLIGENCE SYSTEM — ESP32 FIRMWARE"));
  Serial.printf("[FW] VERSION=%s MODE=TWO-ELECTRODE-EXPERIMENTAL SINGLE_SAMPLE_ADC=1 CAL_METHOD=%s\n",
                HPI_FIRMWARE_VERSION, hpiAdcCaliMethod);
  Serial.println(F("[MODE] TWO-ELECTRODE EXPERIMENTAL | Electrodes: RA (+IN), LA (-IN) | RL: DISCONNECTED"));
  Serial.println(F("[NOTE] Firmware does NOT disable AD8232 RLD or validate two-electrode contact via LO pins."));
  Serial.println(F("[CONFIG] ADC Pin: GPIO34 (ADC1_CH6) | 12-bit | ADC_11db | 200 Hz | 115200 bps"));
  Serial.println(F("[PACKET] HPI,<timestamp_ms>,<raw_adc>,<adc_mv>,<is_event>,<leads_off>"));
  Serial.println(F("=================================================="));
}

void setup() {
  Serial.begin(115200);
  while (!Serial && millis() < 2000);

  pinMode(PIN_ADC_INPUT, INPUT);
  pinMode(PIN_LEADS_OFF_MINUS, INPUT);
  pinMode(PIN_LEADS_OFF_PLUS, INPUT);
  pinMode(PIN_SHUTDOWN_SDN, OUTPUT);
  pinMode(PIN_STATUS_LED, OUTPUT);

  // Enable AD8232 active mode via SDN (HIGH). RLD is NOT touched or disabled by GPIO.
  digitalWrite(PIN_SHUTDOWN_SDN, HIGH);
  digitalWrite(PIN_STATUS_LED, LOW);

  // Configure ESP32 ADC: 12-bit width (0 - 4095), 11dB attenuation on GPIO34 (ADC1_CH6)
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);
  analogSetPinAttenuation(PIN_ADC_INPUT, ADC_11db);
  // Prime Arduino ADC peripheral once before creating single-sample calibration handle
  (void)analogRead(PIN_ADC_INPUT);
  initSingleSampleAdcCalibration();

  printFirmwareInfoBanner();

  // Initialize Hardware Timer for 200 Hz Interrupt (1 MHz base clock, 5000 us alarm)
  timer = timerBegin(1000000);
  timerAttachInterrupt(timer, &onTimer);
  timerAlarm(timer, TIMER_PERIOD_US, true, 0);

  resetDiagnostics();
}

void handleSerialCommands() {
  if (!Serial.available()) return;
  String cmd = Serial.readStringUntil('\n');
  cmd.trim();
  if (cmd == "CMD:INFO" || cmd == "CMD:PING") {
    printFirmwareInfoBanner();
  } else if (cmd == "CMD:CAL_START" || cmd == "CMD:RESET") {
    resetDiagnostics();
    printFirmwareInfoBanner();
    Serial.println(F("[SYSTEM] TWO-ELECTRODE EXPERIMENTAL: Calibration diagnostics reset (300s @ 200 Hz)."));
  } else if (cmd == "CMD:EXP_START") {
    Serial.println(F("[SYSTEM] TWO-ELECTRODE EXPERIMENTAL: Host started experiment monitoring."));
  }
}

void loop() {
  handleSerialCommands();
  if (!sampleReady) {
    return;
  }

  portENTER_CRITICAL(&timerMux);
  sampleReady = false;
  uint32_t currentSample = sampleCounter;
  portEXIT_CRITICAL(&timerMux);

  uint32_t nowMs = millis();

  // Read raw AD8232 comparator pins. Note: In 2-electrode mode without RL & bias resistors,
  // LO+/LO- LOW does NOT validate electrode contact; host treats 2-electrode lead-off as UNKNOWN unless HIGH.
  bool loMinus = (digitalRead(PIN_LEADS_OFF_MINUS) == HIGH);
  bool loPlus = (digitalRead(PIN_LEADS_OFF_PLUS) == HIGH);
  bool leadsOff = (loMinus || loPlus);

  // Single-sample coherent acquisition: sample GPIO34 ONCE, then convert that exact rawAdc to mV.
  uint16_t rawAdc = (uint16_t)analogRead(PIN_ADC_INPUT);
  float adcMv = convertSingleSampleRawToMv(rawAdc);

  // Update ADC diagnostics
  if (rawAdc < diagMinAdc) diagMinAdc = rawAdc;
  if (rawAdc > diagMaxAdc) diagMaxAdc = rawAdc;
  diagAdcSum += rawAdc;
  diagSamples++;
  if (rawAdc == 0) diagZeroCount++;
  if (rawAdc >= 4095) diagMax4095Count++;
  if (leadsOff) diagLeadsOffCount++;

  // Blink status LED slowly when saturated, zero-railed, or RA/LA lead-off active
  if (rawAdc == 0 || rawAdc >= 4095 || leadsOff) {
    digitalWrite(PIN_STATUS_LED, ((currentSample / 25) % 2 == 0) ? HIGH : LOW);
  } else {
    digitalWrite(PIN_STATUS_LED, LOW);
  }

  // Periodic firmware ADC diagnostic summary (every 5 seconds)
  if (diagSamples >= DIAG_INTERVAL_SAMPLES) {
    float avgAdc = (float)diagAdcSum / (float)diagSamples;
    float clipPct = ((float)(diagZeroCount + diagMax4095Count) * 100.0f) / (float)diagSamples;
    float loPct = ((float)diagLeadsOffCount * 100.0f) / (float)diagSamples;
    Serial.printf(
      "[ADC DIAG] fw=%s mode=TWO-ELECTRODE-EXPERIMENTAL adcSample=SINGLE cal=%s samples=%u min=%u max=%u avg=%.1f zero=%u sat4095=%u clip=%.1f%% loPlus=%d loMinus=%d leadsOffPct=%.1f%%\n",
      HPI_FIRMWARE_VERSION, hpiAdcCaliMethod, diagSamples, diagMinAdc, diagMaxAdc, avgAdc,
      diagZeroCount, diagMax4095Count, clipPct, loPlus ? 1 : 0, loMinus ? 1 : 0, loPct
    );
    resetDiagnostics();
  }

  // Transmit unified raw telemetry frame at 200 Hz (no firmware filtering, no fabricated overrides)
  // Format: HPI,<timestamp_ms>,<raw_adc>,<adc_mv>,<is_event>,<leads_off>
  Serial.printf("HPI,%u,%u,%.2f,0,%d\n", nowMs, rawAdc, adcMv, leadsOff ? 1 : 0);
}
