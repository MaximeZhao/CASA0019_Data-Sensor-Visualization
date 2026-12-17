#pragma once
// Keep this mapping: the final confirmed physical wiring, LED9=TX, LED10=RX.
constexpr uint8_t LED_PINS[10]={3,4,5,6,7,11,12,13,43,44};
constexpr uint8_t POT_PIN=1, BUTTON_PIN=2, SDA_PIN=8, SCL_PIN=9, SERVO_PIN=10;
constexpr uint32_t AUTO_HOLD_MS=2500, SELF_TEST_MS=2000;
constexpr uint8_t SELF_TEST_DUTY=4, LED_TEST_DUTY=8;
constexpr bool REVERSE_POT=false;
// Safe INITIAL pulse endpoints, NOT a guarantee of a 270-degree physical sweep.
// Legacy fallback only; PWM stays off until a valid nine-point table is committed.
// Use the serial GAUGE wizard to calibrate; no reflash needed for wider limits.
// Swap endpoints if the gauge turns in the opposite direction.
constexpr int SERVO_ZERO_US=1000, SERVO_MAX_US=2000;
constexpr bool ENABLE_SERVO=true;
constexpr char MQTT_BASE[]="student/CASA0019/afterdark/jiahan/monthly/v1";

// The raw hourly archive remains byte-identical to V4/V5.
constexpr char HOURLY_BASE[]="student/CASA0019/afterdark/jiahan/archive/v1";
