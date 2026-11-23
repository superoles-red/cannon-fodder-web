# Движок Cannon Fodder для браузера

Игра выполняет C++-движок Open Fodder через WebAssembly. Графику, ввод и звук обслуживают SDL3 и SDL3_mixer. Для полной кампании браузер читает оригинальный файл CF_ENG.DAT из памяти вкладки. Сохранения находятся в IndexedDB текущего сайта.

## Сборка

Установите Emscripten 6.0.12, CMake, Ninja, Python 3 и Git. Активируйте окружение Emscripten и выполните из корня репозитория команду ниже.

```sh
bash tools/build-engine.sh
```

Скрипт получает зафиксированные исходники, применяет патчи из этой папки и записывает JS, WASM, пакет ресурсов и лицензионные уведомления в `web/engine`. Переменная `CF_BUILD_ROOT` позволяет выбрать каталог для промежуточных файлов. По умолчанию это `.local/engine-build`.

## Исходники и права

- Движок Open Fodder распространяется на условиях GPL-3.0-or-later. Патчи изменяют сборку, вывод текста и воспроизведение звука в браузере. [Точные исходники](https://github.com/OpenFodder/openfodder/tree/6b2a344a53e33bf87212e3fcc96cb94bc35003d0)
- Данные демоверсии PC Format, оригинальные музыкальные банки Cannon Fodder для Amiga и описания кампаний взяты из репозитория данных Open Fodder. Автор оригинальной игры — Sensible Software. Звуковые эффекты воспроизводятся из оригинальных PC-файлов. Демоверсия также использует свою заглавную музыку из CANNON2.DAT. [Данные Open Fodder](https://github.com/OpenFodder/data/tree/3feb494023e4d008f8d7b548167e3e9ad31bad29)
- Код SDL и SDL_mixer распространяется по лицензии zlib. Исходники встроенного проигрывателя трекерной музыки libxmp закреплены как подмодуль SDL_mixer. [SDL 3.4.2](https://github.com/libsdl-org/SDL/tree/release-3.4.2) · [SDL_mixer 3.2.4](https://github.com/libsdl-org/SDL_mixer/tree/release-3.2.4)
- Сборка использует инструменты и браузерную среду Emscripten. [Исходники Emscripten 6.0.12](https://github.com/emscripten-core/emscripten/tree/6.0.12)

Полная игра принадлежит её правообладателям. Для её запуска требуется оригинальный файл данных из собственного издания. Тексты лицензий для поставляемого движка находятся в `web/engine/licenses`.
