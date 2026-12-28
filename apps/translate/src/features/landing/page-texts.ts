import type { DemoLocale } from "~/features/landing/demo-project";

// A section of the page is a row of the sheet too: one key, one text per language.
// `next` ends in `link`, which leads to the next section.
export interface SectionText {
  title: string;
  text: string;
  next: string;
  link: string;
  back: string;
}

export type SectionId = "behind" | "on_the_page" | "your_files";

export const sectionTexts: Record<
  SectionId,
  Record<DemoLocale, SectionText>
> = {
  behind: {
    en: {
      title: "Behind",
      text: "When a text is replaced in one language, the older ones get a mark. Jaan only picked a friendlier word here, so press Still matches. Or make the 12 a 10, save, and see who falls behind.",
      next: "Not sure where a text shows? Change it",
      link: "on the page",
      back: "Row above: Every change",
    },
    et: {
      title: "Maha jäänud",
      text: "Kui üks keel saab uue teksti, saavad vanemad märgi külge. Jaan valis siin ainult sõbralikuma sõna, nii et vajuta Still matches. Või pane 12 asemele 10, salvesta ja vaata, kes maha jääb.",
      next: "Ei tea, kus tekst paistab? Muuda seda",
      link: "lehel endal",
      back: "Ülemine rida: Iga muudatus",
    },
    fi: {
      title: "Jäljessä",
      text: "Kun yksi kieli saa uuden tekstin, vanhemmat saavat merkin. Jaan vain vaihtoi tähän ystävällisemmän sanan, joten paina Still matches. Tai vaihda 12:n tilalle 10, tallenna ja katso, kuka jää jälkeen.",
      next: "Etkö tiedä, missä teksti näkyy? Muuta sitä",
      link: "itse sivulla",
      back: "Ylempi rivi: Jokainen muutos",
    },
  },
  on_the_page: {
    en: {
      title: "On the page",
      text: "Add one script to your staging site. Then your team presses Alt+Shift+E, clicks a text and writes the new one right there, in every language. Here it is already on. Click one.",
      next: "What you save goes to",
      link: "your files",
      back: "Row above: Behind",
    },
    et: {
      title: "Lehel endal",
      text: "Lisa oma testlehele üks skript. Siis vajutab su tiim Alt+Shift+E, klõpsab tekstil ja kirjutab uue sealsamas, igas keeles. Siin on see juba sees. Klõpsa mõnel.",
      next: "See, mille salvestad, jõuab",
      link: "sinu failidesse",
      back: "Ülemine rida: Maha jäänud",
    },
    fi: {
      title: "Itse sivulla",
      text: "Lisää testisivustollesi yksi skripti. Sitten tiimisi painaa Alt+Shift+E, klikkaa tekstiä ja kirjoittaa uuden siihen, joka kielellä. Tässä se on jo päällä. Klikkaa jotakin.",
      next: "Se, minkä tallennat, päätyy",
      link: "tiedostoihisi",
      back: "Ylempi rivi: Jäljessä",
    },
  },
  your_files: {
    en: {
      title: "Your files",
      text: "Your app reads its texts from JSON files in your repo, one per language. translate pull writes them. translate check stops the build when a file is behind or a text is missing.",
      next: "All of it, one text per row, is",
      link: "your sheet",
      back: "Row above: On the page",
    },
    et: {
      title: "Sinu failid",
      text: "Sinu rakendus loeb tekste oma repo JSON-failidest, igal keelel on oma fail. translate pull kirjutab need. translate check peatab buildi, kui fail on maha jäänud või tekst puudub.",
      next: "Kõik koos, iga tekst oma real, on",
      link: "sinu tabel",
      back: "Ülemine rida: Lehel endal",
    },
    fi: {
      title: "Tiedostosi",
      text: "Sovelluksesi lukee tekstit reposi JSON-tiedostoista, joka kielellä on omansa. translate pull kirjoittaa ne. translate check pysäyttää buildin, kun tiedosto on jäljessä tai teksti puuttuu.",
      next: "Kaikki yhdessä, jokainen teksti omalla rivillään, on",
      link: "taulukkosi",
      back: "Ylempi rivi: Itse sivulla",
    },
  },
};
