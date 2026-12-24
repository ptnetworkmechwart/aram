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

## Éves elszámolás forintban

A napló [az MVM A1 tarifájával az OPUS TITÁSZ területén](https://www.mvmnext.hu/aram/servlet/download?amp=&id=16214&type=file#page=1) számol. A kedvezményes ár bruttó 35,293 Ft/kWh, a magasabb ár 70,104 Ft/kWh. A havi alapdíj 153,035 Ft. A [kedvezményes éves mennyiséget](https://gyik.mvmnext.hu/aram/lakossagi-felhasznalokent-mennyi-villamos-energiat-vasarolhatok-rezsicsokkentett-aron) augusztus 1-jén újrakezdve, a napok arányában osztja el. Az időszakok határán a mérések között egyenletes fogyasztást feltételez. Az árak a programban rögzítettek.

A számítás az éves leolvasás utáni naptól a következő leolvasásig tart, a naptári nézetben is. Az addigi napi átlagot vetítjük előre a várható fordulónapig. A becsült éves díjban 12 havi alapdíj szerepel. Ha már van következő éves mérés, az a tényleges zárás. A még le nem zárt évben a következő év azonos napja a terv.

A napló [a szokásos 11 részszámlával](https://www.mvmnext.hu/aram/pages/aloldal.jsp?id=14098372) számol, a hiányzókhoz a legutóbbi összeget veszi alapul. Rögzítheted az egyes részszámlák bruttó értékét. Ennek hiányában az alkalmazás a kedvezményes nettó díjsorok és az áfa alapján becsli a havi összeget. A teljes időszakra jutó befizetéseket az **Éves elszámolás → Részletek → Részszámlák pontosítása** menüben felülírhatod. Ha üresen mented el ezt a mezőt, ismét az automatikus becslés lesz érvényes.

A részszámlák és az éves díj különbsége mutatja a várható jóváírást vagy ráfizetést. A tényleges leolvasás dátuma, a szezonális fogyasztás, az árak, a befizetések, a kerekítés és az egyéb elszámolási tételek miatt az MVM végösszege eltérhet.

## Átvitel iPhone-ra

[A Safari és a főképernyős webalkalmazás külön helyi tárhelyet használ.](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/) Ha a főképernyős napló üres, a Safariban válaszd a **Napló másolása a főképernyőhöz** gombot. Az ikonról megnyitva koppints a **Napló beillesztése** gombra. A vágólaphoz csak az adott gomb megnyomásakor kér hozzáférést az alkalmazás. A személyes indítólink is beilleszthető. Ha a naplóban már van bejegyzés, a **Beállítások → Napló beillesztése** útvonalon is elérhető az egyesítés. Eltérő értékeknél az adott készüléken tárolt adat marad meg.

Ez egyszeri átvitel. Az új állásokat a főképernyőről érdemes rögzíteni. Legyen külön fájlba mentett biztonsági másolatod is. Frissítéskor a korábbi gyorsítótár miatt szükség lehet az alkalmazás bezárására és újbóli elindítására. Az ikont és a webhelyadatokat tartsd meg.

## Adatok

A mentés a böngésző helyi tárhelyén történik. A privát mód bezárása vagy a webhelyadatok törlése adatvesztést okozhat. Az eszközök között nincs automatikus szinkronizálás. Használd rendszeresen a JSON-mentést. Importnál a kiválasztott mentés jóváhagyás után lecseréli az aktuális adatokat.

A személyes indítólink a cím töredékében tartalmazhat kezdőadatokat. A böngésző csak új napló esetén tölti be őket automatikusan. A hivatkozás birtokában más is megismerheti a kezdőadatokat, ezért ne oszd meg nyilvánosan. A későbbi mérések nem kerülnek az indítólinkbe.

## Futtatás

A Render statikus webhelyként szolgálja ki a `public` mappát. Nincs külső futásidejű függőség. A helyi előnézet parancsa `python3 -m http.server 8080 --bind 127.0.0.1 --directory public`. A számítások tesztjei a `node --test energy.test.cjs` paranccsal futnak. Kiadás előtt frissítsd a `public/sw.js` gyorsítótár-verzióját.

A Manrope betűtípus és a Lucide ikonok licence a `public/LICENSES.txt` fájlban olvasható.
