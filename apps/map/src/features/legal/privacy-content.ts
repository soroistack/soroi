export type PrivacyText = {
  lang: "en" | "et";
  title: string;
  lead: string;
  sections: { title: string; paragraphs: string[]; list?: string[] }[];
};

export const PRIVACY: PrivacyText[] = [
  {
    lang: "en",
    title: "Privacy in Soroi Map",
    lead: "This page covers the Soroi Map app for iPhone and Android, and the map at map.soroi.dev. The phone app has no account and no ads. We do not sell your data.",
    sections: [
      {
        title: "Your location",
        paragraphs: [
          "The app uses your location only while it is open, and only after you allow it. The app sends an exact position to the Soroi Map server in these cases:",
        ],
        list: [
          "You search. The app sends your position with the words you type, while you type, so that near places come first.",
          "You ask for a route. The app sends your position, the destination and how you travel.",
          "You leave the route during a drive. The app sends your position and the direction you move in, and gets a new route.",
          "You press and hold the map, or turn on Need parking. The app sends that point or the destination, not your own position.",
        ],
      },
      {
        title: "How long the server keeps it",
        paragraphs: [
          "The server uses a position to answer you and does not save it in a database. It keeps up to 500 recent searches in memory, with the position rounded to about one kilometre and without your name. Newer searches push them out.",
          "The server sees the IP address of every request, as every web server does. It saves it only in an error report.",
          "The turn-by-turn guidance itself runs on your phone.",
        ],
      },
      {
        title: "Share my speed",
        paragraphs: [
          "This setting is off until you turn it on. While it is on and you drive a car route, the app sends your exact positions and their times every 30 seconds, with a random code made for that drive. It sends no name, account or phone identifier.",
          "The server works out from the positions how fast each road moves, and routes other drivers around slow roads. A road counts as slow only when two different vehicles report it. The positions stay in memory for up to about 5 minutes after the last one, and the speed of each road for about 15 minutes. Then the server deletes them. Nothing goes to a database.",
          "The shared positions can include the streets where your drive starts and ends. You can turn the setting off at any time.",
        ],
      },
      {
        title: "Other services",
        paragraphs: ["Soroi Map uses open map services. They get this:"],
        list: [
          "Photon by komoot finds places. It gets your search words and your position rounded to about one kilometre from our server, and the point you press when it is outside Estonia. It does not get your IP address.",
          "The OSRM server of FOSSGIS plans routes outside Estonia. It gets the start, the stops and the destination from our server and writes requests to its log. It does not get your IP address.",
          "OpenFreeMap sends the map itself straight to your phone or browser. It sees your IP address and which area of the map you look at.",
          "The voice comes from the speech engine of your phone. On Android that can be an engine from Google or another company.",
        ],
      },
      {
        title: "Page views and error reports",
        paragraphs: [
          "The map inside the app is a web page of ours. It counts page views with Soroi Analytics: the page, the time, the type of device, the browser, the site you came from and, when known, the country. A code made from your IP address and browser tells visitors apart for one day. We do not save the IP address there and set no cookies for it.",
          "When something breaks, the page or the server sends a report to Soroi Errors. It holds the error, your browser and system version, the last steps on the page and your IP address. A report about a failed request can also hold what you searched for and the position in that request. We use the reports to fix the error. They have no fixed deletion date.",
        ],
      },
      {
        title: "On your phone",
        paragraphs: [
          "Home, work and your settings are saved on your phone. The server sees home or work only when you ask for a route to it. The backup of your phone can hold a copy. When you delete the app, they go too.",
        ],
      },
      {
        title: "On the web",
        paragraphs: [
          "At map.soroi.dev you can sign in with a Soroi account. Then home and work are saved in your account until you remove them. A link to a route holds its stops, so an error report from the web page can hold them too. A link to a place can make our server ask Nominatim, an OpenStreetMap service, for that place.",
        ],
      },
      {
        title: "Questions",
        paragraphs: [
          "Write to the contact address on the Soroi Map page in the App Store or Google Play. Shared drives have no name on them, so we cannot find yours among them.",
        ],
      },
    ],
  },
  {
    lang: "et",
    title: "Privaatsus Soroi Mapis",
    lead: "See leht käib Soroi Mapi iPhone'i ja Androidi rakenduse ning kaardi map.soroi.dev kohta. Telefonirakenduses pole kontot ega reklaame. Me ei müü sinu andmeid.",
    sections: [
      {
        title: "Sinu asukoht",
        paragraphs: [
          "Rakendus kasutab sinu asukohta ainult siis, kui see on avatud, ja ainult sinu loal. Rakendus saadab täpse asukoha Soroi Mapi serverisse järgmistel juhtudel:",
        ],
        list: [
          "Sa otsid. Rakendus saadab trükkimise ajal otsingusõnad koos sinu asukohaga, et lähemad kohad oleksid eespool.",
          "Sa küsid teekonda. Rakendus saadab sinu asukoha, sihtkoha ja liikumisviisi.",
          "Sa kaldud sõidu ajal teekonnast kõrvale. Rakendus saadab sinu asukoha ja liikumissuuna ning saab uue teekonna.",
          "Sa vajutad pikalt kaardile või lülitad sisse parkimiskoha otsingu (Need parking). Rakendus saadab selle punkti või sihtkoha, mitte sinu asukoha.",
        ],
      },
      {
        title: "Kui kaua server seda hoiab",
        paragraphs: [
          "Server kasutab asukohta sulle vastamiseks ega salvesta seda andmebaasi. Mälus on kuni 500 viimast otsingut, mille asukoht on ümardatud umbes ühe kilomeetrini ja mille juures pole sinu nime. Uuemad otsingud tõrjuvad vanad välja.",
          "Server näeb iga päringu IP-aadressi nagu iga veebiserver. Salvestab ta selle ainult veateates.",
          "Pöördejuhised arvutab sinu telefon ise.",
        ],
      },
      {
        title: "Kiiruse jagamine (Share my speed)",
        paragraphs: [
          "See seade on väljas, kuni sa selle ise sisse lülitad. Kui see on sees ja sa sõidad autoteekonda, saadab rakendus iga 30 sekundi järel sinu täpsed asukohad koos kellaaegadega ja selle sõidu jaoks loodud juhusliku koodi. Nime, kontot ega telefoni tunnust see ei saada.",
          "Server arvutab asukohtadest, kui kiiresti liiklus igal teel liigub, ja juhib teised autojuhid aeglastest teedest mööda. Tee loetakse aeglaseks alles siis, kui sellest annab märku kaks eri sõidukit. Asukohad on mälus kuni umbes 5 minutit pärast viimast asukohta ja tee kiirus umbes 15 minutit. Seejärel server kustutab need. Andmebaasi ei jõua midagi.",
          "Jagatud asukohtade hulgas võivad olla ka tänavad, kus su sõit algab ja lõpeb. Seade on igal ajal välja lülitatav.",
        ],
      },
      {
        title: "Teised teenused",
        paragraphs: [
          "Soroi Map kasutab avatud kaarditeenuseid. Need saavad järgmised andmed:",
        ],
        list: [
          "Photon (komoot) otsib kohti. See saab meie serverist sinu otsingusõnad ja umbes ühe kilomeetrini ümardatud asukoha ning väljaspool Eestit ka punkti, millele sa kaardil vajutad. Sinu IP-aadressi see ei saa.",
          "FOSSGISi OSRM-server arvutab teekonnad väljaspool Eestit. See saab meie serverist alguspunkti, vahepeatused ja sihtkoha ning kirjutab päringud oma logisse. Sinu IP-aadressi see ei saa.",
          "OpenFreeMap saadab kaardi otse sinu telefoni või brauserisse. See näeb sinu IP-aadressi ja seda, millist kaardi osa sa vaatad.",
          "Hääl tuleb sinu telefoni kõnemootorist. Androidis võib see olla Google'i või mõne teise ettevõtte oma.",
        ],
      },
      {
        title: "Lehevaatamised ja veateated",
        paragraphs: [
          "Rakenduses olev kaart on meie veebileht. See loeb lehevaatamisi Soroi Analyticsiga: leht, kellaaeg, seadme tüüp, brauser, leht, millelt sa tulid, ja riik, kui see on teada. Sinu IP-aadressist ja brauserist tehtud kood eristab külastajaid ühe päeva jooksul. IP-aadressi me seal ei salvesta ega kasuta selleks küpsiseid.",
          "Kui midagi läheb katki, saadab leht või server teate Soroi Errorsisse. Selles on viga, sinu brauseri ja süsteemi versioon, viimased sammud lehel ja sinu IP-aadress. Ebaõnnestunud päringu teates võivad olla ka sinu otsingusõnad ja päringus olnud asukoht. Kasutame teateid vea parandamiseks. Kindlat kustutamise tähtaega neil ei ole.",
        ],
      },
      {
        title: "Sinu telefonis",
        paragraphs: [
          "Kodu, töökoht ja seaded on salvestatud sinu telefoni. Server näeb kodu või töökohta ainult siis, kui sa küsid sinna teekonda. Koopia võib olla sinu telefoni varukoopias. Rakenduse kustutamisel kaovad ka need andmed.",
        ],
      },
      {
        title: "Veebis",
        paragraphs: [
          "Aadressil map.soroi.dev saad sisse logida Soroi kontoga. Siis on kodu ja töökoht salvestatud sinu kontole, kuni sa need eemaldad. Teekonna link sisaldab selle peatusi, seega võivad need olla ka veebilehe veateates. Koha lingi avamisel võib meie server küsida selle koha andmeid OpenStreetMapi teenusest Nominatim.",
        ],
      },
      {
        title: "Küsimused",
        paragraphs: [
          "Kirjuta kontaktaadressil, mille leiad Soroi Mapi lehelt App Store'is või Google Plays. Jagatud sõitude juures pole nime, seega ei saa me sinu omi teiste hulgast üles leida.",
        ],
      },
    ],
  },
];
