// Russian text for the DOS CD editions of both games. Keep names in game
// data unchanged: the campaign loader also uses English strings as keys.
(() => {
  "use strict";

  const text = new Map(Object.entries({
    "THE SENSIBLE INITIATION": "Боевое крещение от Sensible",
    "IT'S A JUNGLE OUT THERE": "Кругом джунгли",
    "ONWARD VIRGIN SOLDIERS": "Вперёд, новобранцы!",
    "BRIDGE OVER THE RIVER PIE": "Мост через реку Пай",
    "TRASH ENEMY HQ": "Разгром вражеского штаба",
    "ANTARCTIC ADVENTURE": "Антарктическое приключение",
    "BUGGER ME IT'S COLD": "Чёрт, ну и холодина!",
    "SUPER SMASHING NAMTASTIC": "Вьетнам, полный восторг!",
    "BEACHY HEAD": "Мыс Бичи-Хед",
    "PIER PRESSURE": "Давка на пирсе",
    "VILLAGE PEOPLE": "Деревенские жители",
    "QUICKSAND": "Зыбучие пески",
    "THOSE VICIOUS VIKINGS": "Эти свирепые викинги",
    "THE VALLEY OF ICE": "Ледяная долина",
    "A NICE SET OF BAZOOKAS": "Славная парочка базук",
    "MY BEAUTIFUL SKIDU": "Мой прекрасный снегоход",
    "WESTWARD HO": "Курс на запад!",
    "THE GRAND CANYON": "Большой каньон",
    "TRIGGER HAPPY": "Палец на спуске",
    "GREENLAND REDBLOOD": "Красная кровь Гренландии",
    "THE SLIPPERY STAIRWAY": "Скользкая лестница",
    "RETURN TO REYKJAVIK": "Возвращение в Рейкьявик",
    "EVIL KNIEVEL": "Ивел Книвел",
    "GUERRILLA WARFARE": "Партизанская война",
    "HAVE A NICE TRIP": "Счастливого пути!",
    "BANG BANG YOU'RE DEAD": "Пиф-паф, ты убит!",
    "DELIVERANCE": "Избавление",
    "JEEP JUMP": "Прыжок на джипе",
    "GREAT SCOTT GOOD SHOT": "Вот это выстрел!",
    "ROUND THE GARDEN": "Вокруг сада",
    "IN AT THE DEEP END": "Сразу на глубину",
    "ONE GIGANTIC DUST BOWL": "Одна сплошная пыльная чаша",
    "THE SQUARE DANCE": "Кадриль",
    "PENNY FOR THE GUY": "Пенни на чучело Гая",
    "TANKY IN THE MIDDLE": "Танк в центре",
    "IF IT MOVES KILL IT": "Бей всё, что движется",
    "A GOOD HARD TANK": "Крепкий танк",
    "JUNGLE BLOODY JUNGLE": "Джунгли, чёртовы джунгли",
    "LORD OF THE FLIES": "Повелитель мух",
    "WHAT A BIG CHOPPER": "Ну и здоровая вертушка!",
    "DONKEYTASTIC": "Ослепительный осёл",
    "CHILLER THRILLER KILLER": "Мороз по коже",
    "AN ICICLE MADE FOR TWO": "Сосулька на двоих",
    "TANK YOU VERY MUCH": "Огромное танк-ю!",
    "DEATH AND GLORY": "Смерть и слава",
    "NORTH FACE OF THE EIGER": "Северная стена Айгера",
    "RESCUE EL PRESIDENTE": "Спасти Эль Президенте",
    "CHILL OUT ICEMAN": "Остынь, Ледышка",
    "MOORS MURDERERS": "Убийцы с пустошей",
    "MUCH MUCH MOOR": "Всё дальше в пустошь",
    "BOMB ALLEY": "Бомбовая аллея",
    "IT'S ALL MINE": "Здесь всё заминировано",
    "SANDY CRACK": "Песчаная расщелина",
    "AIRLIFT": "Воздушный мост",
    "GET ORF MOI LAAND": "А ну сгинь с моей земли!",
    "SHEEP DIP": "Купальня для овец",
    "CHOCS AWAY CHAPPIES": "Убрать колодки, парни!",
    "A BRIDGE TOO FAR": "Слишком далёкий мост",
    "GOING UNDERGROUND": "Уходим под землю",
    "ETON RIFLES": "Итонские стрелки",
    "SEWERS CANAL": "Сточный канал",
    "THE MOOR THE MERRIER": "В пустоши веселее",
    "NO WAY IN": "Входа нет",
    "UNDERPANTS ELECTRIC": "Электрические подштанники",
    "TAKE YOUR PARTNERS": "Разбейтесь по парам",
    "THE SCROUNGERS": "Нахлебники",
    "PLENTY OF ROOM": "Места хватит",
    "FRANZ KLAMMER": "Франц Кламмер",
    "THE DOORS": "Двери",
    "DIABLO DOWNSTAIRS": "Дьявол в подвале",
    "LOOK OUT": "Берегись!",
    "MOORS THE PITY": "Пустошь, да и только",
    "TANK TOP": "На танковой броне",
    "TANKTASTIC": "Танкастика!",
    "THE GREAT ESCAPE": "Большой побег",
    "WHOOPEEE": "Ура-а-а!",
    "EXPLORE MY HOLE": "Загляни в мою нору",
    "TOO MUCH MAN": "Ну ты даёшь, мужик!",
    "DESERT DISASTER": "Бедствие в пустыне",
    "ROCKET MAN": "Человек-ракета",
    "RUNNING OUT OF IDEAS": "Идеи на исходе",
    "AND THEY'RE OFF": "И вот они стартовали!",
    "GO FOR IT": "Вперёд!",
    "MOORS ET MORTEM": "Пустошь и смерть",
    "SHEEP SHAGGERS DELIGHT": "Отрада любителя овец",
    "IRELAND RECORDS": "Ирландские пластинки",
    "GAWD HELP ME": "Господи, помоги!",
    "CHOPPER CRAZY": "Вертолётное безумие",
    "STOP THE PIGEON": "Остановите голубя!",
    "BOMB THE BASE": "Разбомбить базу",
    "SAVE THAT SCUMBAG": "Спасти этого мерзавца",
    "ONE MAN THREE CHOPPERS": "Один боец и три вертолёта",
    "A WATERY GRAVE": "Могила под водой",
    "SYSTEM OFF": "Система отключена",
    "STICK EM UP COD BREATH": "Руки вверх, рыбья морда!",
    "DONKEYDEATHTASTICELASTIC": "Ослосмертесногсшибатика",
    // Cannon Fodder 2
    "THIS IS HOW IT BEGINS": "Вот как всё начиналось",
    "HAPPY DAYS ARE HERE AGAIN": "Снова счастливые дни",
    "MY LOVE HAS GOT A GUN": "У моей любви есть пушка",
    "BOOM BANG A BANG": "Бум-бада-бум",
    "THIS AIN'T PIZMO BEACH": "Это вам не Пизмо-Бич",
    "TAKE ME I'M YOURS": "Я весь твой",
    "I WANT TO KILL SOMEBODY": "Хочу кого-нибудь убить",
    "COMPOUND FRACTURE": "Открытый перелом",
    "SAY IT WITH ROCKETS": "Скажи это ракетами",
    "TIPPER TOPPER": "Выше головы",
    "IS IT A BIRD": "Это птица?",
    "I BELIEVE IN SPACE": "Я верю в космос",
    "I'M GOING OUT OF MY WAY": "Пойду в обход",
    "HANG WITH ME JOE": "Держись за меня, Джо",
    "UH OH WE'RE IN TROUBLE": "Ой, мы влипли",
    "LADY LOVE YOUR COUNTRY": "Леди, любите родину",
    "A BIT OF BULLY": "Немного задиристости",
    "WIZARD PRANKS": "Проделки волшебника",
    "THE SWORDS OF 1000 MEN": "Мечи тысячи воинов",
    "AN ENGLISHMAN'S HOME": "Дом англичанина",
    "ASSAULT AND BATTERING": "Штурм и натиск",
    "BACK TO THE FUTURE": "Назад в будущее",
    "TICKY TICKY TIMEBOMB": "Тик-так, бомба",
    "FEERSUM ENDJINN": "Ужасный двигатель",
    "NEVER SAW IT COMING": "Вот так сюрприз",
    "IN THE MIDDLE WITH YOU": "С тобой посередине",
    "JUST THIS ONE TO GO": "Остался всего один",
    "1  2  X  U": "Раз, два, крест, ты",
    "TERMINAL BEACH": "Последний пляж",
    "DESERT EAGLES": "Орлы пустыни",
    "ALL THIS AND MORE": "И это ещё не всё",
    "CHOPPA STOPPA": "Остановить вертушку",
    "A DIP IN THE POOL": "Купание в бассейне",
    "COLLATERAL DAMAGE": "Сопутствующий ущерб",
    "YOU CAN RUN": "Можешь бежать",
    "DON'T WANNA GET STONED": "Только не камнями",
    "OOH FAYE DUNAWAY": "Ох уж эта Фэй Данауэй",
    "WATUSI RODEO": "Родео ватуси",
    "A KNIGHT ON THE TOWN": "Рыцарь на прогулке",
    "SMILE WITH MR UKELELE": "Улыбнись мистеру Укулеле",
    "VEGETABLE MEN": "Люди-овощи",
    "IDONTMINDBEINGONMYOWN": "Мнеинеплохоодному",
    "LOST IN A FOREST": "Заблудились в лесу",
    "SPEEDWAY STAR": "Звезда спидвея",
    "IDIOT COUNTRY": "Страна дураков",
    "WISH THE LADS WERE HERE": "Вот бы ребят сюда",
    "SOMEONE GIVE HER A GUN": "Дайте ей кто-нибудь пушку",
    "ERUTUF EHT OT KCAB": "Еещудуб в дазан",
    "NEW GUYS IN TOWN": "Новички в городе",
    "MEAN STREETS": "Злые улицы",
    "THE OLD MAIN DRAG": "Старый проспект",
    "FREAK YOU MELON FARMER": "Ах ты, бахчевод!",
    "A RAIN'S GONNA COME": "Скоро дождь",
    "WILLIAM TELL ME": "Вильгельм, скажи-ка",
    "FREEWAY ENTERPRISE": "Предприятие на шоссе",
    "AMBUSH CITY LIMITS": "Засада на окраине",
    "BETWEEN PLANETS": "Между планетами",
    "QUARANTINE": "Карантин",
    "UNCHAINED MELODIES": "Мелодии на воле",
    "BEEN DRIVIN' FOR DAYS NOW": "Который день за рулём",
    "GRIDLOCK": "Пробка",
    "SIDEWALKING": "По тротуару",
    "RIGHT ACROSS THE STREET": "Через дорогу",
    "KASIMIR S PULASKI DAY": "День Казимира Пулавского",
    "I WISH I COULD FLY": "Вот бы летать",
    "TRAVEL'S IN MY BLOOD": "Жажда странствий",
    "LOVER'S LEAP": "Прыжок влюблённых",
    "THE ROAD FROM HELL": "Дорога из ада",
    "FOREST BUTCHER BOY": "Юный лесной мясник",
    "F KLAMMER STRIKES AGAIN": "Ф. Кламмер снова в деле",
    "ALL THE SAME TO ME": "Мне всё равно",
    "TWO'S COMPANY": "Вдвоём веселее",
    "CHARLIE WHISKEY": "Чарли Виски",
    "LOOK AT THAT UGLY MOON": "Какая страшная луна",
    "THE WEB IN FRONT": "Впереди паутина",
    "SHOCKER IN GLOOMTOWN": "Ужас в мрачном городе",
    "THERE'S A RIOT GOIN' ON": "Здесь бунтуют",
    "SHOPPER'S PARADISE": "Рай для покупателей",
    "CHEDDINGTON": "Чеддингтон",
    "KISS KISS MOLLY'S LIPS": "Губы Молли",
    "A STAR FOR EVERYONE": "Каждому по звезде",
    "TAKE IT TO THE BRIDGE": "К мосту",
    "NO QUARTERS GIVEN": "Пощады не будет",
    "FEEL THE PAIN": "Почувствуй боль",
    "GARY GILMORE'S EYES": "Глаза Гэри Гилмора",
    "CLOSING IN ON DEATH": "На шаг ближе к смерти",
    "EVE OF DESTRUCTION": "Накануне гибели",
    "SIX MILLION AND FOUR": "Шесть миллионов и четыре",
    "PLACES NOT TO GO TO": "Куда лучше не ходить",
    "WISH THEM ALL DEAD": "Чтоб они все сдохли",
    "FARAWAY BUT TOO CLOSE": "Далеко, но слишком близко",
    "RETURN TO BLOODY DOVE": "Возвращение в Блади-Дав",
    "HOTDOGS WITH EVERYTHING": "Хот-доги со всем",
    "JESUS HAD A TWIN": "У Иисуса был близнец",
    "A SEA WITH THREE STARS": "Море с тремя звёздами",
    "CATCH 23": "Уловка номер 23",
    "ACTIVATE ALL SWITCHES": "Включите все переключатели",
    "RESCUE HOSTAGE": "Спасите заложника",
    "KILL ALL ENEMY": "Уничтожьте всех врагов",
    "DESTROY ENEMY BUILDINGS": "Разрушьте вражеские здания",
    "RESCUE HOSTAGES": "Спасите заложников",
    "PROTECT ALL CIVILIANS": "Защитите всех мирных жителей",
    "KIDNAP ENEMY LEADER": "Захватите командира противника",
    "DESTROY FACTORY": "Уничтожьте завод",
    "DESTROY COMPUTER": "Уничтожьте компьютер",
    "GET CIVILIAN HOME": "Доставьте мирного жителя домой",
    "BRIEFING": "Боевой приказ",
    "THIS IS YOUR LAST CHANCE": "Это ваш последний шанс",
    "GAME PAUSED": "Пауза",
    "CAMPAIGNS": "Кампании",
    "RANDOM MAP": "Случайная карта",
    "SINGLE MAP": "Одна карта",
    "OPTIONS": "Настройки",
    "HELP": "Помощь",
    "QUIT": "Выход",
    "KEYS": "Клавиши",
    "ABOUT": "Об игре",
    "BACK": "Назад",
    "CONTROLS": "Управление",
    "CHOOSE YOUR MISSION": "Выберите задание",
    "SELECT A CAMPAIGN": "Выберите кампанию",
    "NO CAMPAIGNS INSTALLED": "Нет доступных кампаний",
    "MAP MODES REQUIRE RETAIL DATA": "Для этих режимов нужна полная игра",
    "UP": "Вверх",
    "DOWN": "Вниз",
    "SYSTEM": "Система",
    "MISSION": "Задание",
    "FULLSCREEN": "Во весь экран",
    "MOUSE LOCK": "Захват мыши",
    "SIZE UP": "Увеличить",
    "SIZE DOWN": "Уменьшить",
    "BACK ABORT": "Назад / отбой",
    "PAUSE": "Пауза",
    "MAP": "Карта",
    "WEAPON": "Оружие",
    "SQUAD": "Отряд",
    "AUTOSAVE": "Автосохранение",
    "LOAD INVINC": "Загр. / бессмертие",
    "WIN MISSION": "Пройти задание",
    "SPACE": "Пробел",
    "PLUS": "Плюс",
    "MINUS": "Минус",
    "VIDEO": "Экран",
    "INPUT": "Ввод",
    "FLOW": "Показ",
    "DISPLAY AND WINDOW SETTINGS": "Настройки экрана и окна",
    "MOUSE AND POINTER SETTINGS": "Настройки мыши и указателя",
    "CHOOSE WHICH SCREENS TO SHOW": "Какие экраны показывать",
    "GAME PREFERENCES AND SOUND": "Параметры игры и звука",
    "DISPLAY MODE": "Режим экрана",
    "WINDOW SCALE": "Масштаб окна",
    "INTEGER SCALING": "Целый масштаб",
    "BILINEAR FILTERING": "Сглаживание",
    "ALTERNATE MOUSE": "Альт. управление мышью",
    "MOUSE LOCKED": "Захват мыши",
    "MOUSE SPEED": "Скорость мыши",
    "INTRO SEQUENCE": "Вступление",
    "MISSION BRIEFING": "Боевой приказ",
    "SERVICE SCREENS": "Награды и потери",
    "RECRUITMENT HILL": "Набор бойцов",
    "DEFAULT PLATFORM": "Платформа",
    "DEFAULT GAME": "Игра",
    "COPY PROTECTION": "Проверка копии",
    "CF1 CD32 VIDEO": "Видео CD32",
    "SOUND": "Звук",
    "CHEAT KEYS": "Чит-клавиши",
    "WINDOWED": "В окне",
    "AUTO": "Авто",
    "ON": "Вкл.",
    "OFF": "Выкл.",
    "DEFAULTS": "Сбросить",
    "SAVE": "Сохранить",
    "CANCEL": "Отмена",
    "SAVE GAME": "Сохранение",
    "LOAD GAME": "Загрузка",
    "SELECT SAVED GAME": "Загрузить игру",
    "DELETE SAVE": "Удалить запись?",
    "OVERWRITE SAVE": "Заменить запись?",
    "DELETE": "Удалить",
    "OVERWRITE": "Заменить",
    "LOAD": "Загрузить",
    "CONTINUE GAME": "Продолжить игру",
    "EXISTING SAVES": "Сохранения",
    "HOME                AWAY": "Наши / Враги",
    "NO SAVES": "Нет записей",
    "SELECTED SAVE": "Выбрана запись",
    "DATE UNKNOWN": "Дата неизвестна",
    "NO SAVES FOUND": "Нет сохранений",
    "SAVE NAME": "Имя записи",
    "SELECT A SAVE": "Выберите запись",
    "DETAILS": "Сведения",
    "CONFIRM": "Подтвердить",
    "YES": "Да",
    "NO": "Нет",
    "THIS GAME IS NOT IN ANY WAY": "Эта игра выпущена",
    "ENDORSED BY THE": "без одобрения",
    "ROYAL BRITISH LEGION": "Королевского британского легиона",
    "A SENSIBLE SOFTWARE GAME": "Игра Sensible Software",
    "STARRING": "В главных ролях",
    "AS": "в роли",
    "CO. STARRING": "Также в ролях",
    "SPECIAL GUEST STAR": "Специальный гость",
    "PROGRAM DESIGN": "Программирование",
    "GRAPHIC DESIGN": "Графика",
    "SOUND EFFECTS AND MUSIC": "Звуковые эффекты и музыка",
    "ORIGINAL SOUNDTRACK": "Оригинальная музыка",
    "CAMERAMAN": "Оператор",
    "VEHICLE AND STUNTS": "Транспорт и трюки",
    "FLATBED SCANNING": "Сканирование изображений",
    "COSTUMES": "Костюмы",
    "JR OUT OF DALLAS": "Джей Ар из «Далласа»",
    "SGT. BILKO": "Сержант Билко",
    "AN AUDIO VISUAL MAGIC": "Версию подготовила",
    "ENTERTAINMENT CONVERSION": "Audio Visual Magic Entertainment",
    "PC PROGRAMMING": "Программирование версии для ПК",
    "PC GRAPHICS": "Графика версии для ПК",
    "PC SOUND AND MUSIC": "Звук и музыка версии для ПК",
    "PC VERSION PRODUCED": "Продюсеры версии для ПК",
    "BY": "",
    "AND": "и",
    "DESIGNED BY": "Авторы игры",
  }));

  function translate(source) {
    // A player may choose a Cyrillic save name in either game language.
    if (/[А-ЯЁ]/i.test(source)) return source;
    const key = source.trim().toUpperCase();
    if (text.has(key)) return text.get(key);
    const date = /^(\d+) (JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) (\d{4}) (\d{2})(\d{2})$/.exec(key);
    if (date) {
      const months = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
      const index = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"].indexOf(date[2]);
      return date[1] + " " + months[index] + " " + date[3] + " " + date[4] + ":" + date[5];
    }
    let details = /^MISSION (\d+) PHASE (\d+)$/.exec(key);
    if (details) return "Миссия " + details[1] + ", этап " + details[2];
    details = /^TROOPS (\d+)$/.exec(key);
    if (details) return "Бойцов: " + details[1];
    let match = /^MISSION (\d+)$/.exec(key);
    if (match) return "Миссия " + match[1];
    match = /^PHASE (\d+) OF (\d+)$/.exec(key);
    if (match) return "Этап " + match[1] + " из " + match[2];
    match = /^WITH (\d+) SOLDIERS? YOU MUST$/.exec(key);
    if (match) return "Бойцов в отряде: " + match[1];
    match = /^(\d+) RECRUITS? REMAINING$/.exec(key);
    if (match) return "Новобранцев в резерве: " + match[1];
    return null;
  }

  // Only text is rasterized. DOS draws the maps, soldiers, portraits, UI
  // ornaments and all other imagery from the game's unchanged data file.
  const sizes = [10, 17, 16, 16, 9];
  const maxWidths = [308, 308, 308, 308, 190];
  const labels = new Map();
  let context;

  function label(source, kind) {
    if (api.language !== "ru" && !/[А-ЯЁ]/i.test(source)) return null;
    const key = kind + ":" + source;
    if (labels.has(key)) return labels.get(key);
    const [english, limit] = source.split("\x1f");
    const value = translate(english);
    let result = null;
    if (value !== null) {
      if (!context) context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const ctx = context;
      const font = "bold " + sizes[kind] + "px Arial, sans-serif";
      ctx.font = font;
      const display = value.toUpperCase();
      // Recruitment paints two score columns with a counter between them.
      const scoreboard = /^HOME +AWAY$/.test(source);
      const naturalWidth = scoreboard ? 236 : Math.ceil(ctx.measureText(display).width);
      const width = Math.min(Number(limit) || maxWidths[kind], maxWidths[kind], naturalWidth);
      const height = sizes[kind] + 1;
      ctx.canvas.width = Math.max(1, width);
      ctx.canvas.height = height;
      ctx.font = font;
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "white";
      if (scoreboard) {
        const [home, away] = display.split(" / ");
        ctx.fillText(home, 0, sizes[kind] - 2);
        ctx.fillText(away, width - ctx.measureText(away).width, sizes[kind] - 2);
      } else if (width) {
        ctx.fillText(display, 0, sizes[kind] - 2, width);
      }
      const rgba = ctx.getImageData(0, 0, Math.max(1, width), height).data;
      const dots = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (rgba[(y * width + x) * 4 + 3] >= 125) dots.push([x, y]);
        }
      }
      result = { width, height, dots };
    }
    // Includes dynamic counters and user filenames. Bound their cache lifetime.
    if (labels.size > 2048) labels.clear();
    labels.set(key, result);
    return result;
  }

  function readRowColors(heap, letter, cols, rows, palette) {
    // The DOS blitter advances 160 packed bytes per row (a 320px sprite sheet).
    const total = new Uint16Array(16);
    const rules = [];
    for (let y = 0; y < rows; y++) {
      const counts = new Uint8Array(16);
      let last = 0;
      for (let x = 0; x < cols; x++) {
        const pair = heap[letter + y * 160 + (x >> 1)];
        const nibble = x % 2 ? pair & 15 : pair >> 4;
        if (nibble) { counts[nibble]++; last = x + 1; }
      }
      let most = 0;
      for (let n = 1; n < 16; n++) {
        if (counts[n] > counts[most]) most = n;
      }
      if (y >= 2 && y < rows - 1) {
        for (let n = 1; n < 16; n++) total[n] += counts[n];
      }
      // The underlined title sprite has a continuous horizontal strip.
      rules.push(last >= 5 && counts[most] === last ? (palette | most) : 0);
    }
    let most = 0;
    for (let n = 1; n < 16; n++) if (total[n] > total[most]) most = n;
    return { ink: most ? palette | most : 0, rules };
  }

  const api = {
    language: "ru",
    translate,
    canDraw(source) {
      return (api.language === "ru" || /[А-ЯЁ]/i.test(source)) && translate(source) !== null;
    },
    width(source, kind) {
      const item = label(source, kind);
      return item ? item.width : -1;
    },
    draw(source, kind, x, y, heap, start, stride, height, letter, cols, rows, palette, underlined) {
      const item = label(source, kind);
      if (!item || !item.width) return;
      const sampled = letter && rows && cols ? readRowColors(heap, letter, cols, rows, palette) : null;
      const ink = sampled?.ink || [0xfd, 0xfb, 0xf7][palette] || 0xfd;
      const put = (dx, dy, color) => {
        const px = x + dx, py = y + dy;
        if (px >= 0 && px < stride && py >= 0 && py < height) heap[start + py * stride + px] = color;
      };
      // Retain the original palette and title rules. The Cyrillic letter
      // shapes come from the system typeface and stay within the original cell.
      if (underlined && sampled) {
        for (let row = 0; row < rows; row++) {
          if ((row < 3 || row >= rows - 3) && sampled.rules[row]) {
            for (let dx = 0; dx < item.width; dx++) put(dx, row, sampled.rules[row]);
          }
        }
      }
      const offset = underlined ? 2 : 0;
      for (const [dx, dy] of item.dots) put(dx, dy + offset, ink);
    }
  };
  globalThis.CFText = api;
})();
