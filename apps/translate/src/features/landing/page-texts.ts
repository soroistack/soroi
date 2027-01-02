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

export type SectionId = "on_the_page" | "your_files" | "behind";

export const sectionTexts: Record<
  SectionId,
  Record<DemoLocale, SectionText>
> = {
  on_the_page: {
    en: {
      title: "On the page",
      text: "Add one script to your staging site. Then your team presses Alt+Shift+E, clicks a text and writes the new one right there, in every language. Here it is already on. Click one.",
      next: "What you save goes to",
      link: "your files",
      back: "Row above: Where a text shows",
    },
    et: {
      title: "Lehel endal",
      text: "Lisa oma testlehele üks skript. Siis vajutab su tiim Alt+Shift+E, klõpsab tekstil ja kirjutab uue sealsamas, igas keeles. Siin on see juba sees. Klõpsa mõnel.",
      next: "See, mille salvestad, jõuab",
      link: "sinu failidesse",
      back: "Ülemine rida: Kus tekst paistab",
    },
    fi: {
      title: "Itse sivulla",
      text: "Lisää testisivustollesi yksi skripti. Sitten tiimisi painaa Alt+Shift+E, klikkaa tekstiä ja kirjoittaa uuden siihen, joka kielellä. Tässä se on jo päällä. Klikkaa jotakin.",
      next: "Se, minkä tallennat, päätyy",
      link: "tiedostoihisi",
      back: "Ylempi rivi: Missä teksti näkyy",
    },
  },
  your_files: {
    en: {
      title: "Your files",
      text: "Your app reads its texts from JSON files in your repo, one per language. translate pull writes them. translate check stops the build when a file is behind or a text is missing.",
      next: "When a text changes in one language, the others are",
      link: "behind",
      back: "Row above: On the page",
    },
    et: {
      title: "Sinu failid",
      text: "Sinu rakendus loeb tekste oma repo JSON-failidest, igal keelel on oma fail. translate pull kirjutab need. translate check peatab buildi, kui fail on maha jäänud või tekst puudub.",
      next: "Kui tekst muutub ühes keeles, jäävad teised",
      link: "maha",
      back: "Ülemine rida: Lehel endal",
    },
    fi: {
      title: "Tiedostosi",
      text: "Sovelluksesi lukee tekstit reposi JSON-tiedostoista, joka kielellä on omansa. translate pull kirjoittaa ne. translate check pysäyttää buildin, kun tiedosto on jäljessä tai teksti puuttuu.",
      next: "Kun teksti muuttuu yhdellä kielellä, muut ovat",
      link: "jäljessä",
      back: "Ylempi rivi: Itse sivulla",
    },
  },
  behind: {
    en: {
      title: "Behind",
      text: "When a text is replaced in one language, the older ones get a mark. Jaan only picked a friendlier word here, so press Still matches. Or make the 12 a 10, save, and see who falls behind.",
      next: "Who changed what, and why, is all in",
      link: "your sheet",
      back: "Row above: Your files",
    },
    et: {
      title: "Maha jäänud",
      text: "Kui üks keel saab uue teksti, saavad vanemad märgi külge. Jaan valis siin ainult sõbralikuma sõna, nii et vajuta Still matches. Või pane 12 asemele 10, salvesta ja vaata, kes maha jääb.",
      next: "Kes mida muutis ja miks, on kõik kirjas",
      link: "sinu tabelis",
      back: "Ülemine rida: Sinu failid",
    },
    fi: {
      title: "Jäljessä",
      text: "Kun yksi kieli saa uuden tekstin, vanhemmat saavat merkin. Jaan vain vaihtoi tähän ystävällisemmän sanan, joten paina Still matches. Tai vaihda 12:n tilalle 10, tallenna ja katso, kuka jää jälkeen.",
      next: "Kuka muutti mitä ja miksi, löytyy",
      link: "taulukostasi",
      back: "Ylempi rivi: Tiedostosi",
    },
  },
};
