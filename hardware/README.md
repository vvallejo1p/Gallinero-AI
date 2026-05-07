# Hardware — Instrucciones de arranque

## Orden de encendido (IMPORTANTE)

1. Conectar laptop a la red WiFi de la granja
2. Verificar IP de la laptop: `ipconfig` en Windows
3. Si la IP cambió, actualizar en `complemento_a_proyecto_seguridad2.ino`
4. Instalar dependencias si es la primera vez:
   pip install flask gradio_client requests
5. Correr el proxy:
   python proxy.py
6. Verificar que diga: Running on http://0.0.0.0:5000
7. Encender los ESP32s

## URLs importantes
- Dashboard: https://gallinero-ai.vercel.app
- Endpoint de alertas: https://gallinero-ai.vercel.app/api/alert
- XIAO ESP32-S3 stream: http://[IP_XIAO]/stream
