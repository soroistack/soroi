export const customer = {
  id: "c1",
  name: "Mart Tamm",
  phone: "+372 5566 7781",
  email: "mart.tamm@gmail.com",
  address: "Pärnu mnt 102, Tallinn",
  company: "",
  since: "2023",
  marketing: true,
};

export interface Car {
  id: string;
  plate: string;
  model: string;
  year: number;
  torque: string;
  pressure: string;
}

export const cars: Car[] = [
  { id: "car1", plate: "487 MKL", model: "Škoda Octavia", year: 2019, torque: "120 Nm", pressure: "2,4 / 2,3 bar" },
  { id: "car2", plate: "112 TMM", model: "Toyota RAV4", year: 2022, torque: "103 Nm", pressure: "2,5 / 2,5 bar" },
];

export interface TireSet {
  id: string;
  plate: string;
  description: string;
  season: "Talv" | "Suvi";
  tread: string;
  location: string;
  status: "stored" | "onCar";
}

export const tireSets: TireSet[] = [
  { id: "t1", plate: "487 MKL", description: "Nokian Hakkapeliitta R5 205/55 R16", season: "Talv", tread: "6,5 mm", location: "Riiul B-14", status: "onCar" },
  { id: "t2", plate: "487 MKL", description: "Michelin Primacy 4 205/55 R16", season: "Suvi", tread: "4,2 mm", location: "Riiul B-14", status: "stored" },
  { id: "t3", plate: "112 TMM", description: "Continental WinterContact 225/65 R17", season: "Talv", tread: "7,8 mm", location: "Riiul C-03", status: "stored" },
];

export const history = [
  { id: "h1", date: "30.10.2026", service: "Rehvivahetus 17″", plate: "487 MKL", priceCents: 5900, status: "next" as const },
  { id: "h2", date: "18.04.2026", service: "Rehvivahetus 16″ + hoiustamine", plate: "487 MKL", priceCents: 10900, status: "done" as const },
  { id: "h3", date: "02.11.2025", service: "Rehvivahetus 16″", plate: "487 MKL", priceCents: 4900, status: "done" as const },
];
