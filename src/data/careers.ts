export interface Career {
  slug: string;
  name: string;
  shortName: string;
  color: string;
  gradient: string;
  icon: string;
  description: string;
}

export const CAREERS: Career[] = [
  {
    slug: "enfermeria",
    name: "Enfermería",
    shortName: "Enfermería",
    color: "#13aacd",
    gradient: "from-cyan-600 to-sky-400",
    icon: "HeartPulse",
    description: "Cuidado integral y prevención de la salud",
  },
  {
    slug: "odontologia",
    name: "Odontología",
    shortName: "Odontología",
    color: "#0785ad",
    gradient: "from-sky-600 to-cyan-400",
    icon: "Smile",
    description: "Salud oral y estomatológica",
  },
  {
    slug: "obstetricia",
    name: "Obstetricia",
    shortName: "Obstetricia",
    color: "#0e7490",
    gradient: "from-cyan-700 to-sky-400",
    icon: "Baby",
    description: "Salud materna y neonatal",
  },
  {
    slug: "farmacia-bioquimica",
    name: "Farmacia y Bioquímica",
    shortName: "Farmacia y Bioquímica",
    color: "#2563eb",
    gradient: "from-blue-600 to-cyan-400",
    icon: "Pill",
    description: "Farmacoterapia, PRM y bioquímica",
  },
  {
    slug: "biologia",
    name: "Biología",
    shortName: "Biología",
    color: "#0891b2",
    gradient: "from-cyan-600 to-teal-400",
    icon: "Dna",
    description: "Ciencias biológicas y laboratorio",
  },
  {
    slug: "nutricion",
    name: "Nutrición",
    shortName: "Nutrición",
    color: "#0284c7",
    gradient: "from-sky-600 to-cyan-300",
    icon: "Apple",
    description: "Nutrición clínica y salud alimentaria",
  },
  {
    slug: "tecnologia-medica",
    name: "Tecnología Médica",
    shortName: "Tec. Médica",
    color: "#06b6d4",
    gradient: "from-cyan-500 to-sky-300",
    icon: "Microscope",
    description: "Laboratorio, imágenes y terapia",
  },
  {
    slug: "medicina",
    name: "Medicina",
    shortName: "Medicina",
    color: "#0369a1",
    gradient: "from-sky-700 to-cyan-400",
    icon: "Stethoscope",
    description: "Medicina general y especialidades",
  },
  {
    slug: "trabajo-social",
    name: "Trabajo Social",
    shortName: "Trabajo Social",
    color: "#0ea5e9",
    gradient: "from-sky-500 to-cyan-300",
    icon: "HandHeart",
    description: "Salud pública e intervención social",
  },
  {
    slug: "psicologia",
    name: "Psicología",
    shortName: "Psicología",
    color: "#1d4ed8",
    gradient: "from-blue-700 to-sky-400",
    icon: "Brain",
    description: "Salud mental y comportamiento humano",
  },
];

export const getCareerBySlug = (slug: string): Career | undefined =>
  CAREERS.find((c) => c.slug === slug);
