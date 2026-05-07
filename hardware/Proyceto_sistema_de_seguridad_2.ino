#include "esp_camera.h"
#include <WiFi.h>

// Config WiFi
const char* ssid = "Totalplay-42A8";
const char* password = "42A835F2832RNYkS";

// Configuración de cámara (ajusta según tu módulo OV3660/XIAO)
camera_config_t config = {
  .pin_pwdn = -1,
  .pin_reset = -1,
  .pin_xclk = 10,
  .pin_sscb_sda = 11,
  .pin_sscb_scl = 12,
  .pin_d7 = 13,
  .pin_d6 = 9,
  .pin_d5 = 8,
  .pin_d4 = 7,
  .pin_d3 = 6,
  .pin_d2 = 5,
  .pin_d1 = 4,
  .pin_d0 = 3,
  .pin_vsync = 2,
  .pin_href = 18,
  .pin_pclk = 17,
  .xclk_freq_hz = 20000000,
  .ledc_timer = LEDC_TIMER_0,
  .ledc_channel = LEDC_CHANNEL_0,
  .pixel_format = PIXFORMAT_JPEG,
  .frame_size = FRAMESIZE_QVGA,
  .jpeg_quality = 12,
  .fb_count = 1
};

void setup() {
  Serial.begin(115200);

  // Conexión WiFi
  WiFi.begin(ssid, password);
  Serial.print("Conectando a WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi conectado!");
  Serial.print("IP asignada XIAO: ");
  Serial.println(WiFi.localIP());

  // Inicializar cámara
  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Error inicializando cámara: 0x%x", err);
    return;
  }

  // Llamada a la función que ya está en app_httpd.cpp
  startCameraServer();

  Serial.println("Camera Ready!");
  Serial.print("Snapshot: http://");
  Serial.print(WiFi.localIP());
  Serial.println("/jpg");
  Serial.print("Stream: http://");
  Serial.print(WiFi.localIP());
  Serial.println(":81/stream");
}

void loop() {
  // Nada aquí, el servidor maneja las peticiones
}
