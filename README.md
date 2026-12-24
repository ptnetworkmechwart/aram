# Áramnapló

Telefonon és számítógépen használható magyar nyelvű napló egy folyamatosan növekvő villanyórához. Az alkalmazás regisztráció nélkül, helyben tárolja az adatokat.

## Az első mérés

Írd be a villanyórán látott teljes értéket. Használhatsz tizedespontot vagy tizedesvesszőt. Az ezreseket szóközzel válaszd el, vagy írd egybe a számjegyeket. A dátum alapból a mai nap. Korábbi leolvasás is rögzíthető. Szerkesztéshez koppints a Napló egy sorára.

A szolgáltató által becsült állásokat a **Számla** gombbal külön vidd fel. Az **Éves elszámoló leolvasás** jelölést csak a tényleges éves leolvasásnál használd. A havi fogyasztási célt a beállításokban módosíthatod.

## Hogyan számol a napló?

- A leolvasást az adott nap végére számítja. A fogyasztás két állás különbsége, a napi átlagot az eltelt naptári napok számával osztva kapod. Egy mérés nélküli napon az azt közrefogó két leolvasás közötti egyenletes fogyasztást feltételezi.
- A havi sorokra koppintva a napi bontást is látod. A hiányos hónapokat csillag jelzi. Az ≈ becslést jelent. A legutóbbi állás után csak külön jelölt előrejelzés készül.
- Az MVM-részszámlát pontosan a megadott időszakra hasonlítja össze. A nyitóállás az első nap előtti este, a záróállás az utolsó nap estéje. A záróállás eltérése és az időszaki fogyasztás eltérése külön érték.
- Az éves cél a havi cél tizenkétszerese. Ez tervezési segédlet. A szolgáltató tényleges elszámolása, a befizetett összeg és az esetleges kedvezményhatár ettől különbözhet.
- Az éves keret az éves leolvasáshoz vagy választhatóan január 1-jéhez igazodik. Az évfordulóig hátralévő napokra egyenletesen oszlik el a keret. Új leolvasás után a napló újraszámol. A korábbi adatok megmaradnak.
- Az eltelt időre jutó éves cél és a felhasznált energia különbsége az időarányos tartalék, illetve túllépés. A keretből hátralévő mennyiség a teljes éves cél és a felhasznált energia különbsége.

## Adatok

A mentés a böngésző helyi tárhelyén történik. A privát mód bezárása vagy a webhelyadatok törlése adatvesztést okozhat. Az eszközök között nincs automatikus szinkronizálás. Használd rendszeresen a JSON-mentést. Importnál a kiválasztott mentés jóváhagyás után lecseréli az aktuális adatokat.

A személyes indítólink a cím töredékében tartalmazhat kezdőadatokat. Ezeket csak üres naplóba tölti be a böngésző. A hivatkozás birtokában más is megismerheti a kezdőadatokat, ezért ne oszd meg nyilvánosan. A későbbi mérések nem kerülnek az indítólinkbe.

## Futtatás

A Render statikus webhelyként szolgálja ki a `public` mappát. Nincs külső futásidejű függőség. A helyi előnézet parancsa `python3 -m http.server 8080 --bind 127.0.0.1 --directory public`. A számítások tesztjei a `node --test energy.test.cjs` paranccsal futnak. Kiadás előtt frissítsd a `public/sw.js` gyorsítótár-verzióját.

A Manrope betűtípus és a Lucide ikonok licence a `public/LICENSES.txt` fájlban olvasható.
