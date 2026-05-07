#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <base64.h>

// Config WiFi
const char* ssid = "Totalplay-42A8";
const char* password = "42A835F2832RNYkS";

// URL de la XIAO (snapshot)
String xiaoUrl = "http://192.168.100.28/capture";

// URL del proxy Flask (tu PC)
String proxyUrl = "http://192.168.100.24:5000/detect";

// Pines para alerta
const int ledPin = 2;     // LED en GPIO2
const int buzzerPin = 4;  // Buzzer en GPIO4

void setup() {
  Serial.begin(115200);
  pinMode(ledPin, OUTPUT);
  pinMode(buzzerPin, OUTPUT);

  WiFi.begin(ssid, password);
  Serial.print("Conectando a WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi conectado!");

  // Mostrar IP local de la WROOM
  Serial.print("IP asignada WROOM: ");
  Serial.println(WiFi.localIP());
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    // 1. Pedir imagen a la XIAO
    HTTPClient http;
    http.begin(xiaoUrl);
    int httpCode = http.GET();

    if (httpCode == 200) {
      WiFiClient* stream = http.getStreamPtr();
      int len = http.getSize();
      uint8_t *imgBuf = (uint8_t*)malloc(len);
      stream->readBytes(imgBuf, len);

      // 2. Convertir a base64
      String imgBase64 = base64::encode(imgBuf, len);
      free(imgBuf);
      http.end();

      // 3. Enviar al proxy
      HTTPClient proxy;
      proxy.begin(proxyUrl);
      proxy.addHeader("Content-Type", "application/json");

      String payload = "{\"image\": \"" + imgBase64 + "\"}";
      int code = proxy.POST(payload);

      Serial.printf("Código HTTP proxy: %d\n", code);

      if (code == 200) {
        String response = proxy.getString();
        Serial.println("Respuesta proxy: " + response);

        // 4. Parsear JSON
        DynamicJsonDocument doc(4096);
        DeserializationError err = deserializeJson(doc, response);
        if (!err) {
          String result = doc["result"];
          Serial.println("Detección: " + result);

          // 5. Activar alerta si detecta perro o gato
          if (result == "dog" || result == "cat") {
            digitalWrite(ledPin, HIGH);
            digitalWrite(buzzerPin, HIGH);
            delay(1000);
            digitalWrite(ledPin, LOW);
            digitalWrite(buzzerPin, LOW);
          }
        } else {
          Serial.println("Error al parsear JSON");
        }
      } else {
        Serial.printf("Error proxy: %d\n", code);
        String response = proxy.getString();
        Serial.println("Respuesta proxy: " + response);
      }
      proxy.end();
    } else {
      Serial.printf("Error al pedir imagen de XIAO: %d\n", httpCode);
      http.end();
    }
  }

  delay(3000); // cada 3 segundos pide una nueva foto
}

