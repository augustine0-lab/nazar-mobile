# Мобильное приложение Nazar и деплой в Google Cloud / Firebase

## Архитектура

- **Сервер Nazar (Next.js 15 + SQLite):** разворачивается в **Google Cloud Run** (`europe-west1`, `1Gi RAM`, `max-instances=1`, `DEMO_SEED=on`, `DEMO_MODE=on`).
- **Android-приложение (`.apk`, пакет `kz.nazar.app`):** собрано на **Capacitor** поверх мобильного интерфейса Nazar с нативными мостами (`MainActivity.java`):
  - нижняя панель вкладок (до 5 вкладок) и выдвижной лист «Ещё» для учителя и родителя;
  - быстрый переключатель ролей («Режим показа») в шапке и в меню;
  - синхронизация Android StatusBar, фирменный Splash Screen, тактильный отклик (Haptics) и двойное нажатие кнопки «Назад» для выхода;
  - разрешения камеры и микрофона для «Взгляда Nazar», «Сканера рюкзака», «Чистого стола», «Надуй шарик», «Светофора тишины» и «Тихой комнаты»;
  - нативная озвучка текста (`TextToSpeech`), печать сводки в PDF (`PrintManager`) и сохранение JSON-экспорта в папку «Загрузки».
- **Портал раздачи APK (Firebase Hosting):** статическая двуязычная страница на `https://<project-id>.web.app` с прямой загрузкой `nazar.apk` и ссылкой на веб-версию.

---

## Быстрый повторный деплой (Windows PowerShell)

1. Убедитесь, что выполнен вход в Google Cloud и Firebase:
   ```powershell
   gcloud auth login
   npx firebase-tools@latest login
   ```
2. Запустите полный конвейер деплоя (Cloud Run → сборка APK → Firebase Hosting):
   ```powershell
   .\scripts\deploy-gcp.ps1 -ProjectId "<ваш-project-id>"
   ```
   При наличии ключа Gemini добавьте `-GeminiApiKey "<ключ>"`.

---

## Локальная сборка APK вручную

```powershell
$env:CAPACITOR_SERVER_URL = "https://<ваш-сервис>.run.app"
npm run mobile:sync
npm run mobile:apk
```

Готовый файл: `android/app/build/outputs/apk/debug/app-debug.apk`.

Для открытия проекта в Android Studio (запуск в эмуляторе или на телефоне по USB):
```powershell
npm run mobile:open
```
