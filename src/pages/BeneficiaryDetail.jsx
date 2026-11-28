import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { ErrorBox, Page, RiskChip, Spinner, StatusChip, VisitType, fmtDate, fmtDateTime, useLoad } from '../components/ui'
import { B } from '../lang'
import { PREGNANCY } from '../labels'

const Row = ({ k, v }) => (
  <div className="flex justify-between gap-3 border-b border-slate-100 py-2 text-sm last:border-0">
    <span className="text-slate-600">{k}</span>
    <span className="text-right font-semibold">{v ?? '—'}</span>
  </div>
)

export default function BeneficiaryDetail() {
  const { id } = useParams()
  const { loading, data, error, reload } = useLoad(() => api.beneficiary(id), [id])
  if (loading) return <Spinner />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const b = data.beneficiary
  const preg = PREGNANCY[b.pregnancy_status]

  return (
    <Page narrow title={b.name} subtitle={b.beneficiary_code + (b.is_demo ? ' · demo' : '')}>
      <Link to={'/visits/new?beneficiary=' + b.id} className="btn-primary w-full">➕ <B hi={b.name.split(' ')[0] + ' की नई विज़िट'} en={'New visit for ' + b.name.split(' ')[0]} /></Link>

      <section className="card">
        <h2 className="mb-1 font-bold"><B hi="विवरण" en="Details" /></h2>
        <Row k={<B hi="प्रकार" en="Type" />} v={b.kind === 'child' ? <B hi="बच्चा" en="Child" /> : <B hi="महिला" en="Woman" />} />
        <Row k={<B hi="उम्र" en="Age" />} v={b.kind === 'child' ? (b.age_months != null ? b.age_months + ' months' : null) : b.age != null ? b.age + ' yrs' : null} />
        <Row k={<B hi="पति / अभिभावक" en="Husband / guardian" />} v={b.husband_guardian_name} />
        <Row k={<B hi="गाँव" en="Village" />} v={b.village} />
        <Row k={<B hi="परिवार की ID" en="Household ID" />} v={b.household_id} />
        <Row k={<B hi="फ़ोन" en="Contact" />} v={b.contact_number} />
        <Row k={<B hi="गर्भावस्था की स्थिति" en="Pregnancy status" />} v={preg ? <B hi={preg.hi} en={preg.en} /> : b.pregnancy_status} />
        {b.expected_delivery_date && <Row k={<B hi="अनुमानित प्रसव तिथि" en="Expected delivery" />} v={fmtDate(b.expected_delivery_date)} />}
        <Row k={<B hi="दर्ज करने की तारीख" en="Registered" />} v={fmtDate(b.registration_date)} />
        {data.mother && (
          <Row k={<B hi="माँ" en="Mother" />} v={<Link className="text-brand-700 underline" to={'/beneficiaries/' + data.mother.id}>{data.mother.name}</Link>} />
        )}
      </section>

      {(data.household_members.length > 0 || data.children.length > 0) && (
        <section className="card">
          <h2 className="mb-1 font-bold"><B hi="परिवार" en="Household" /></h2>
          <ul className="space-y-1">
            {[...data.children, ...data.household_members.filter((h) => !data.children.some((c) => c.id === h.id))].map((h) => (
              <li key={h.id}>
                <Link className="text-brand-700 underline" to={'/beneficiaries/' + h.id}>{h.name}</Link>
                <span className="text-sm text-slate-600"> · {h.kind === 'child' ? <B hi="बच्चा" en="child" /> : <B hi="महिला" en="woman" />}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-bold"><B hi="आने वाले फ़ॉलो-अप" en="Upcoming follow-ups" /></h2>
        {data.upcoming_tasks.length === 0 && <div className="card text-sm text-slate-600"><B hi="कोई बाकी नहीं।" en="None pending." /></div>}
        {data.upcoming_tasks.map((t) => (
          <div key={t.id} className="card flex justify-between gap-2 text-sm"><span>{t.title}</span><b className="shrink-0">{fmtDate(t.due_date)}</b></div>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="font-bold"><B hi="पिछली विज़िट" en="Previous visits" /></h2>
        {data.visits.length === 0 && <div className="card text-sm text-slate-600"><B hi="अभी कोई विज़िट दर्ज नहीं।" en="No visits recorded yet." /></div>}
        {data.visits.map((v) => (
          <Link key={v.id} to={'/visits/' + v.id} className={'card block ' + (v.risk_level === 'high' ? 'border-l-8 border-l-red-700' : '')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b><VisitType type={v.visit_type} /></b>
              <StatusChip status={v.confirmation_status} />
            </div>
            <div className="mt-1 text-sm text-slate-600">{fmtDateTime(v.visit_datetime)}</div>
            <div className="mt-2"><RiskChip level={v.risk_level} /></div>
          </Link>
        ))}
      </section>
    </Page>
  )
}
