# Подпись и настройка GitHub

## Одноразовая настройка владельцем

На доверенном компьютере с openssl, Python 3 и GitHub CLI (gh auth login) из корня репозитория выполните:

```bash
umask 077
mkdir -p "$HOME/.config/auto-continue"
KEY="$HOME/.config/auto-continue/signing.pem"
if [ ! -e "$KEY" ]; then openssl genrsa -out "$KEY" 2048; fi
ID="$(python3 apps/extension/scripts/distribution.py id "$KEY")"
gh secret set CRX_PRIVATE_KEY --repo djakuzi/autoChatGpt < "$KEY"
gh variable set CRX_EXTENSION_ID --repo djakuzi/autoChatGpt --body "$ID"
gh workflow run distribution-publish.yml --repo djakuzi/autoChatGpt --ref main
```

Не запускайте генерацию нового ключа для существующего канала. Сохраните защищённую резервную копию исходного ключа. Публичный ключ в DER/base64 включается только в подписанную сборку; закреплённый ID хранится в GitHub Variables. Секреты не передавайте через чат.

## Проверки

Distribution / Verify использует временный ключ и проверяет два пакета с одним ID, отказ при изменённой подписи и неправильной версии. Distribution / Publish получает production key только на шаге упаковки. В отсутствие секрета или ID публикация CRX пропускается с предупреждением. ZIP-релиз сохраняется.

Не перезаписывать выпущенные assets. При частичной загрузке восстановить недостающие файлы после проверки уже загруженного пакета; metadata загружается последней. Если повторный запуск обнаружил существующие assets без metadata, владелец должен проверить их и устранить конфликт. Pages публикует только проверенный полный набор.

Проверка подписи на CI не заменяет реальную установку/обновление Chrome на Linux и управляемой macOS. До такой проверки указывать ограничение в отчёте.
