import { useState, useEffect } from 'react';
import { dashboardAPI } from '../api';
import { useTranslation } from 'react-i18next';
import {
  Activity, Truck, ShieldAlert,
  TrendingUp, Package, Users
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { labelOf } from '../utils/labels';
import './DashboardPage.css';

const COLORS = ['#EE9B5F', '#10B981', '#3B82F6', '#F59E0B', '#8B5CF6', '#EF4444'];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div style={{
        background: 'var(--color-rock-2)',
        border: '1px solid var(--color-rock-3)',
        borderRadius: 'var(--radius-md)',
        padding: '0.75rem 1rem',
        fontSize: '0.8rem'
      }}>
        <p style={{ color: 'var(--color-ash)', marginBottom: '0.25rem' }}>{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color, fontWeight: 600 }}>
            {p.name}: {typeof p.value === 'number' ? p.value.toLocaleString('fr-FR') : p.value}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export default function DashboardPage() {
  const { t } = useTranslation();
  const [stats, setStats] = useState(null);
  const [charts, setCharts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    Promise.all([dashboardAPI.stats(), dashboardAPI.charts()])
      .then(([s, c]) => {
        setStats(s.data);
        setCharts(c.data);
      })
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p className="text-muted">Chargement du tableau de bord…</p>
      </div>
    );
  }

  if (loadFailed) {
    return <p role="alert">{t('module.load_error')}</p>;
  }

  const labor = stats?.labor;
  const nationalRatio = labor?.total ? Math.round(100 * labor.national / labor.total) : 0;
  const kpis = [
    {
      key: 'pegs.active', label: t('kpi.pegs_active'), icon: Activity,
      suffix: ` / ${stats?.pegs?.total || 0}`
    },
    {
      key: 'production.today_tonnage', label: t('kpi.tonnage'), icon: Package,
      format: (v) => v?.toLocaleString()
    },
    {
      key: 'safety.open_incidents', label: t('kpi.hse_incidents'), icon: ShieldAlert,
    },
    {
      key: 'labor.ratio_national', label: t('kpi.arsp_ratio'), icon: Users,
      value: nationalRatio,
      format: (v) => `${v}%`
    }
  ];

  function getNestedValue(obj, path) {
    return path.split('.').reduce((acc, key) => acc?.[key], obj);
  }

  const productionData = (charts?.production_trend || []).map(p => ({
    date: p.date?.slice(5) || '',
    tonnage: Math.round(p.tonnage || 0)
  }));

  const hseData = Object.entries(charts?.hse_by_type || {}).map(([code, value]) => ({ name: labelOf(code), value }));
  const equipData = Object.entries(charts?.equipment_status || {}).map(([code, value]) => ({ name: labelOf(code), value }));

  return (
    <div className="overview">
      <header className="overview__header">
        <div>
          <h1>{t('nav.dashboard')}</h1>
          <p>{user?.name ? t('dashboard.welcome', { name: user.name }) : t('dashboard.subtitle')}</p>
        </div>
        <span className="overview__status">{t('header.online')}</span>
      </header>

      {/* KPI Cards */}
      <div className="overview__metrics">
        {kpis.map(kpi => {
          const raw = kpi.value ?? getNestedValue(stats, kpi.key);
          const displayVal = kpi.format ? kpi.format(raw) : raw;
          return (
            <div key={kpi.key} className="overview__metric">
              <div className="overview__metric-icon">
                <kpi.icon size={19} aria-hidden="true" />
              </div>
              <div className="overview__metric-value">
                {displayVal ?? '—'}{kpi.suffix || ''}
              </div>
              <div className="overview__metric-label">{kpi.label}</div>
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="overview__charts">
        {/* Production trend */}
        <div className="card overview__production">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <TrendingUp size={18} aria-hidden="true" />
                {t('dashboard.prod_trend')}
              </h2>
              <p className="card-subtitle">{t('dashboard.prod_trend_sub')}</p>
            </div>
          </div>
          <div className="card-body">
            {productionData.length > 0 ? <ResponsiveContainer width="100%" height={240}>
              <LineChart data={productionData} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-rock-3)" />
                <XAxis dataKey="date" tick={{ fill: 'var(--color-stone)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--color-stone)', fontSize: 11 }} />
                <Tooltip content={<CustomTooltip />} />
                <Line
                  type="monotone"
                  dataKey="tonnage"
                  name="Tonnage (t)"
                  stroke="#EE9B5F"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 5, fill: '#EE9B5F' }}
                />
              </LineChart>
            </ResponsiveContainer> : <p className="overview__empty">{t('module.empty')}</p>}
          </div>
        </div>

        {/* HSE Pie */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <ShieldAlert size={18} aria-hidden="true" />
              {t('dashboard.hse_incidents')}
            </h2>
          </div>
          <div className="card-body">
            {hseData.some(item => item.value > 0) ? <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={hseData}
                  cx="50%"
                  cy="45%"
                  innerRadius={60}
                  outerRadius={95}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {hseData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
                <Legend
                  verticalAlign="bottom"
                  height={36}
                  iconType="circle"
                  iconSize={8}
                  formatter={(v) => <span style={{ color: 'var(--color-ash)', fontSize: '0.75rem' }}>{v}</span>}
                />
              </PieChart>
            </ResponsiveContainer> : <p className="overview__empty">{t('module.empty')}</p>}
          </div>
        </div>

        {/* Equipment Bar */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Truck size={18} aria-hidden="true" />
              {t('dashboard.equip_status')}
            </h2>
          </div>
          <div className="card-body">
            {equipData.some(item => item.value > 0) ? <ResponsiveContainer width="100%" height={200}>
              <BarChart data={equipData} layout="vertical" margin={{ left: 20, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-rock-3)" horizontal={false} />
                <XAxis type="number" tick={{ fill: 'var(--color-stone)', fontSize: 11 }} />
                <YAxis dataKey="name" type="category" tick={{ fill: 'var(--color-ash)', fontSize: 11 }} width={100} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="value" name="Nombre" radius={4}>
                  {equipData.map((e, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer> : <p className="overview__empty">{t('module.empty')}</p>}
          </div>
        </div>
      </div>

      {/* Quick stats */}
      <div className="overview__summaries">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t('dashboard.summary_safety')}</h2>
          </div>
          <div className="card-body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {[
                { label: t('dashboard.safety_open'), value: stats?.safety?.open_incidents, color: 'var(--color-ruby)' },
                { label: t('dashboard.safety_critical'), value: stats?.safety?.critical, color: 'var(--color-ruby)' },
              ].map(row => (
                <div key={row.label} className="flex justify-between items-center">
                  <span className="text-sm text-muted">{row.label}</span>
                  <span style={{ color: row.value ? row.color : 'var(--color-chalk)', fontWeight: 700, fontSize: '1.1rem' }}>{row.value ?? 0}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t('dashboard.summary_pegs')}</h2>
          </div>
          <div className="card-body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {[
                { label: t('dashboard.pegs_total'), value: stats?.pegs?.total, color: 'var(--color-chalk)' },
                { label: t('dashboard.pegs_active'), value: stats?.pegs?.active, color: 'var(--color-ok-text)' },
                { label: t('dashboard.pegs_completed'), value: stats?.pegs?.completed, color: 'var(--color-ore-dark)' },
              ].map(row => (
                <div key={row.label} className="flex justify-between items-center">
                  <span className="text-sm text-muted">{row.label}</span>
                  <span style={{ color: row.value ? row.color : 'var(--color-chalk)', fontWeight: 700, fontSize: '1.1rem' }}>{row.value ?? 0}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t('dashboard.summary_arsp')}</h2>
          </div>
          <div className="card-body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {[
                { label: t('dashboard.labor_total'), value: stats?.labor?.total, color: 'var(--color-chalk)' },
                { label: t('dashboard.labor_national'), value: stats?.labor?.national, color: 'var(--color-ok-text)' },
                { label: t('dashboard.labor_expat'), value: stats?.labor?.expat, color: 'var(--color-err-text)' },
              ].map(row => (
                <div key={row.label} className="flex justify-between items-center">
                  <span className="text-sm text-muted">{row.label}</span>
                  <span style={{ color: row.value ? row.color : 'var(--color-chalk)', fontWeight: 700, fontSize: '1.1rem' }}>{row.value ?? 0}</span>
                </div>
              ))}
              <div className="flex justify-between items-center" style={{ borderTop: '1px solid var(--color-rock-3)', paddingTop: '0.5rem' }}>
                <span className="text-sm text-muted">{t('kpi.arsp_ratio')}</span>
                <span style={{ color: nationalRatio ? 'var(--color-ore-dark)' : 'var(--color-chalk)', fontWeight: 700, fontSize: '1.1rem' }}>
                  {nationalRatio}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
