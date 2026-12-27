import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FlaskConical, Map, AlertTriangle, Activity, Hammer, FileText, ChevronRight, PlusCircle, Clock } from 'lucide-react';
import { faceExaminationsAPI, geologyAPI, pegsAPI } from '../../api';
import { asList, gradeText, latestExams } from '../../utils/field';

const ACTIONS = [
  { label: 'Nouvel échantillon', icon: PlusCircle, path: '/geologist/samples', color: 'var(--color-info)' },
  { label: 'Carte des PEG', icon: Map, path: '/geologist/map', color: 'var(--color-gold)' },
  { label: 'Géotechnique', icon: Hammer, path: '/geologist/geotech', color: 'var(--color-warning)' },
  { label: 'Mini-rapport', icon: FileText, path: '/geologist/report', color: 'var(--color-chalk)' },
];
const card = { background: 'var(--color-rock-2)', border: '1px solid var(--color-rock-3)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' };
const row = { display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.5rem', alignItems: 'center', padding: '1rem', background: 'var(--color-surface-soft)', borderRadius: 'var(--radius-md)', marginTop: '0.5rem' };
const title = { color: 'var(--color-white)', fontSize: '1rem', fontWeight: 700, margin: '0 0 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' };
const muted = { margin: 0, color: 'var(--color-stone)' };

export default function GeologistDashboard() {
  // null = non chargé : on affiche « — », jamais un faux zéro.
  const [pegs, setPegs] = useState(null);
  const [samples, setSamples] = useState(null);
  const [exams, setExams] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const load = (api, set) => api.list().then(({ data }) => set(asList(data))).catch(() => setFailed(true));
    load(pegsAPI, setPegs);
    load(geologyAPI, setSamples);
    load(faceExaminationsAPI, setExams);
  }, []);

  const unsafe = exams && [...latestExams(exams).values()].filter((exam) => !exam.safe);
  const kpis = [
    { label: 'PEG actifs', value: pegs?.filter((p) => p.status === 'active').length, icon: Activity, color: 'var(--color-info)' },
    { label: 'Échantillons', value: samples && (samples.length >= 200 ? '200+' : samples.length), icon: FlaskConical, color: 'var(--color-gold)' },
    { label: 'En attente du labo', value: samples?.filter((s) => !gradeText(s)).length, icon: Clock, color: 'var(--color-warning)' },
    { label: 'Fronts à risque', value: unsafe?.length, icon: AlertTriangle, color: unsafe?.length ? 'var(--color-ruby)' : 'var(--color-emerald)' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--color-white)', margin: '0 0 0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <FlaskConical size={32} color="var(--color-emerald)" /> Géologie
        </h1>
        <p style={muted}>Reliant Congo — MPAMA North</p>
      </div>

      {failed && <p role="alert" style={{ ...card, margin: 0, color: 'var(--color-err-text)' }}>Certaines données n'ont pas pu être chargées.</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '1rem' }}>
        {kpis.map(({ label, value, icon: Icon, color }) => (
          <div key={label} style={card}>
            <span style={{ color: 'var(--color-stone)', fontSize: '0.8rem', fontWeight: 700, display: 'flex', gap: '0.5rem', alignItems: 'center' }}><Icon size={18} color={color} /> {label}</span>
            <p style={{ margin: '0.5rem 0 0', fontSize: '2rem', fontWeight: 800, color: 'var(--color-white)' }}>{value ?? '—'}</p>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '2rem', alignItems: 'start' }}>
        <div style={card}>
          <h3 style={title}>Actions rapides</h3>
          {ACTIONS.map(({ label, icon: Icon, path, color }) => (
            <Link key={path} to={path} style={{ ...row, justifyContent: 'space-between', color: 'var(--color-white)', fontWeight: 600, textDecoration: 'none' }}>
              <span style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}><Icon size={20} color={color} /> {label}</span>
              <ChevronRight size={18} color="var(--color-stone)" />
            </Link>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          <div style={card}>
            <h3 style={title}><AlertTriangle size={18} color="var(--color-warning)" /> Fronts à risque (dernière inspection)</h3>
            {!unsafe ? <p style={muted}>Données non chargées.</p>
              : unsafe.length === 0 ? <p style={muted}>{exams.length ? 'Aucun front à risque parmi ceux inspectés.' : 'Aucune inspection enregistrée.'}</p>
                : unsafe.map((x) => (
                  <div key={x._id} style={{ ...row, borderLeft: '4px solid var(--color-ruby)' }}>
                    <strong style={{ color: 'var(--color-white)' }}>{x.peg_id}</strong>
                    <span style={{ color: 'var(--color-chalk)' }}>{x.hazards_observed || (x.ground_condition === 'safe' ? 'Ventilation non conforme' : 'Terrain instable')}</span>
                    <span style={{ color: 'var(--color-stone)' }}>{x.date}</span>
                  </div>
                ))}
          </div>

          <div style={card}>
            <h3 style={title}><FlaskConical size={18} color="var(--color-info)" /> Derniers échantillons</h3>
            {!samples ? <p style={muted}>Données non chargées.</p>
              : samples.length === 0 ? <p style={muted}>Aucun échantillon enregistré.</p>
                : samples.slice(0, 5).map((s) => (
                  <div key={s._id} style={row}>
                    <strong style={{ color: 'var(--color-white)' }}>{s.sample_id}</strong>
                    <span style={{ color: 'var(--color-chalk)' }}>{s.peg_id || '—'}</span>
                    <span style={{ color: 'var(--color-white)', fontWeight: 700 }}>{gradeText(s) || 'En attente'}</span>
                    <span style={{ color: 'var(--color-stone)' }}>{s.date || '—'}</span>
                  </div>
                ))}
          </div>
        </div>
      </div>
    </div>
  );
}
