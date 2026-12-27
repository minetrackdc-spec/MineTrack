import { useEffect } from 'react';
import { LayoutDashboard, FlaskConical, Map, Hammer, FileText, UserCircle, Eye } from 'lucide-react';
import AppShell from '../AppShell';

// Toutes les pages du rôle sont chargées dès l'ouverture : elles restent utilisables sous terre.
const pages = import.meta.glob('../../pages/geologist/Geologist*.jsx');

const links = [
  { to: '/geologist/dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { to: '/geologist/samples', label: 'Échantillonnage', icon: FlaskConical },
  { to: '/geologist/map', label: 'Carte des PEG', icon: Map },
  { to: '/geologist/geotech', label: 'Géotechnique', icon: Hammer },
  { to: '/geologist/face-exam', label: 'Face Examination', icon: Eye },
  { to: '/geologist/report', label: 'Mini-rapport', icon: FileText },
  { to: '/geologist/profile', label: 'Mon profil', icon: UserCircle },
];
const dock = links.slice(0, 3);

export default function GeologistLayout() {
  useEffect(() => { Object.values(pages).forEach((load) => load().catch(() => {})); }, []);
  return <AppShell roleLabel="Géologie" links={links} dock={dock} />;
}
