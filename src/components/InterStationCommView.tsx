import {useEffect, useState, type FormEvent} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileDown,
  MessageSquarePlus,
  Paperclip,
  Printer,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  apiFetch,
  downloadAuthenticatedFile,
  type AuthUser,
  type InterStationRequest,
  type Language,
  type PublicBranding,
  type StationRecord,
} from '../types.ts';
import {exportInterStationCommunicationPdf} from './PdfExport.ts';

interface InterStationCommViewProps {
  token: string;
  user: AuthUser;
  lang: Language;
  branding: PublicBranding;
}

type CommTab = 'all' | 'sent' | 'received' | 'pending' | 'replied' | 'closed';

export function InterStationCommView({token, user, lang, branding}: InterStationCommViewProps) {
  const [requests, setRequests] = useState<InterStationRequest[]>([]);
  const [stations, setStations] = useState<StationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<CommTab>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // New Request modal
  const [createOpen, setCreateOpen] = useState(false);
  const [reqForm, setReqForm] = useState({
    sending_station: user.station,
    receiving_station: '',
    related_case_number: '',
    priority: 'Normal',
    subject: '',
    message: '',
    request_date: new Date().toISOString().slice(0, 10),
  });
  const [reqFiles, setReqFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Thread Detail + Official Response modal
  const [selectedReq, setSelectedReq] = useState<InterStationRequest | null>(null);
  const [respForm, setRespForm] = useState({
    message: '',
    case_status: 'Under Investigation',
    authorized_signature: `${user.full_name} — ${user.station}`,
    approve_sharing: true,
  });
  const [respFiles, setRespFiles] = useState<File[]>([]);
  const [actionBusy, setActionBusy] = useState(false);

  const isSuper = user.role === 'SUPER_ADMIN';
  const canCreate = isSuper || user.action_permissions.create;
  const canEdit = isSuper || user.action_permissions.edit;
  const canApprove = isSuper || user.action_permissions.approve;
  const canExport = isSuper || user.action_permissions.export_pdf;
  const canDownload = isSuper || user.action_permissions.download;

  async function loadAll() {
    setLoading(true);
    try {
      const [commRes, stRes] = await Promise.all([
        apiFetch<{items: InterStationRequest[]}>('/api/communications/requests', {}, token),
        apiFetch<{items: StationRecord[]}>('/api/stations', {}, token).catch(() => ({items: []})),
      ]);
      setRequests(commRes.items);
      setStations(stRes.items);
      if (selectedReq) {
        const refreshed = commRes.items.find((r) => r.id === selectedReq.id) || null;
        setSelectedReq(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xogta xiriirka lama soo dejin karin.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  async function handleCreateRequest(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('sending_station', reqForm.sending_station);
      fd.append('receiving_station', reqForm.receiving_station);
      fd.append('related_case_number', reqForm.related_case_number);
      fd.append('priority', reqForm.priority);
      fd.append('subject', reqForm.subject);
      fd.append('message', reqForm.message);
      fd.append('request_date', reqForm.request_date);
      for (const file of reqFiles) {
        fd.append('files', file);
      }

      const created = await apiFetch<{id: string; reference_number: string}>(
        '/api/communications/requests',
        {method: 'POST', body: fd},
        token
      );
      setCreateOpen(false);
      setReqForm({
        sending_station: user.station,
        receiving_station: '',
        related_case_number: '',
        priority: 'Normal',
        subject: '',
        message: '',
        request_date: new Date().toISOString().slice(0, 10),
      });
      setReqFiles([]);
      setSuccess(
        lang === 'so'
          ? `Codsiga rasmiga ah (${created.reference_number}) waa la diray.`
          : `Official request (${created.reference_number}) sent successfully.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dirista codsigu way fashilantay.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusUpdate(reqItem: InterStationRequest, nextStatus: string) {
    setError('');
    setSuccess('');
    setActionBusy(true);
    try {
      await apiFetch(
        `/api/communications/requests/${reqItem.id}/status`,
        {method: 'PUT', body: JSON.stringify({status: nextStatus})},
        token
      );
      setSuccess(
        lang === 'so'
          ? `Xaaladda codsiga ${reqItem.reference_number} waxaa loo beddelay ${nextStatus}.`
          : `Request ${reqItem.reference_number} updated to ${nextStatus}.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cusboonaysiinta xaaladdu way fashilantay.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleApproveSharing(reqItem: InterStationRequest) {
    setError('');
    setSuccess('');
    setActionBusy(true);
    try {
      await apiFetch(`/api/communications/requests/${reqItem.id}/approve-sharing`, {method: 'POST'}, token);
      setSuccess(
        lang === 'so'
          ? `Wadaagga xogta ee ${reqItem.reference_number} waa la ansixiyay.`
          : `Information sharing approved for ${reqItem.reference_number}.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ansixinta wadaagga xogtu way fashilantay.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSendResponse(e: FormEvent) {
    e.preventDefault();
    if (!selectedReq) return;
    setError('');
    setSuccess('');
    setActionBusy(true);
    try {
      const fd = new FormData();
      fd.append('message', respForm.message);
      fd.append('case_status', respForm.case_status);
      fd.append('authorized_signature', respForm.authorized_signature);
      fd.append('approve_sharing', String(respForm.approve_sharing && canApprove));
      for (const file of respFiles) {
        fd.append('files', file);
      }

      const res = await apiFetch<{reference_number: string}>(
        `/api/communications/requests/${selectedReq.id}/respond`,
        {method: 'POST', body: fd},
        token
      );
      setRespForm({
        message: '',
        case_status: 'Under Investigation',
        authorized_signature: `${user.full_name} — ${user.station}`,
        approve_sharing: canApprove,
      });
      setRespFiles([]);
      setSuccess(
        lang === 'so'
          ? `Jawaabta rasmiga ah (${res.reference_number}) waa la diray.`
          : `Official response (${res.reference_number}) submitted.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dirista jawaabtu way fashilantay.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDownloadAttachment(attId: string, filename: string) {
    setError('');
    try {
      await downloadAuthenticatedFile(`/api/media/documents/${attId}`, token, filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Faylka lama soo dejin karin.');
    }
  }

  const filtered = requests.filter((r) => {
    if (tab === 'sent' && r.sending_station !== user.station) return false;
    if (tab === 'received' && r.receiving_station !== user.station) return false;
    if (tab === 'pending' && !['Pending', 'Received', 'Under Review'].includes(r.status)) return false;
    if (tab === 'replied' && r.status !== 'Replied') return false;
    if (tab === 'closed' && !['Closed', 'Rejected'].includes(r.status)) return false;

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [r.reference_number, r.subject, r.related_case_number, r.sending_station, r.receiving_station]
      .some((f) => (f || '').toLowerCase().includes(q));
  });

  const tabItems: Array<{id: CommTab; label: string}> = [
    {id: 'all', label: lang === 'so' ? 'Dhammaan' : 'All Requests'},
    {id: 'sent', label: lang === 'so' ? 'La Diray' : 'Sent'},
    {id: 'received', label: lang === 'so' ? 'La Helay' : 'Received'},
    {id: 'pending', label: lang === 'so' ? 'Sugaya' : 'Pending'},
    {id: 'replied', label: lang === 'so' ? 'Laga Jawaabay' : 'Replied'},
    {id: 'closed', label: lang === 'so' ? 'Xiran' : 'Closed'},
  ];

  const statusColor = (st: string) => {
    if (st === 'Replied') return 'text-emerald-700';
    if (st === 'Rejected') return 'text-red-700';
    if (st === 'Closed') return 'text-slate-500';
    if (st === 'Under Review' || st === 'Received') return 'text-navy-700';
    return 'text-amber-700';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-navy-900">
            {lang === 'so' ? 'Xiriirka Saldhigyada & Wadaagga Kiisaska' : 'Inter-Station Communication & Case Sharing'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Codsiyada rasmiga ah, wadaagga xogta la ansixiyay, jawaabaha saldhigyada, iyo soo saarista PDF.'
              : 'Official inter-station requests, approved dossier sharing, responses, and PDF exports.'}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setReqForm((prev) => ({
                ...prev,
                sending_station: user.station,
                receiving_station:
                  stations.find((s) => s.name !== user.station)?.name || '',
              }));
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4 text-gold-400" />
            <span>{lang === 'so' ? 'Codsi Saldhig Cusub' : 'New Station Request'}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Sub-tabs & Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1.5">
          {tabItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-navy-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              lang === 'so' ? 'Raadi Reference, Kiis, ama Saldhig...' : 'Search ref, case #, or station...'
            }
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-navy-700"
          />
        </div>
      </div>

      {/* Request List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {lang === 'so' ? 'Waa la soo dejinayaa...' : 'Loading requests...'}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            {lang === 'so'
              ? 'Ma jiraan codsiyo xiriir oo ku habboon shaandhada hadda.'
              : 'No inter-station communication requests match the current filter.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  setSelectedReq(item);
                  setRespForm({
                    message: '',
                    case_status: 'Under Investigation',
                    authorized_signature: `${user.full_name} — ${user.station}`,
                    approve_sharing: canApprove,
                  });
                }}
                className="p-4 sm:px-6 hover:bg-slate-50 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-navy-800 tabular-nums">
                      {item.reference_number}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className={`font-semibold ${statusColor(item.status)}`}>{item.status}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">{item.priority}</span>
                    {item.related_case_number && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-700 tabular-nums">
                          {item.related_case_number}
                        </span>
                      </>
                    )}
                    {item.approved_for_sharing && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-emerald-700 font-semibold">
                          {lang === 'so' ? 'Wadaag La Ansixiyay' : 'Sharing Approved'}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="font-display font-bold text-sm text-slate-900 truncate">
                    {item.subject}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {item.sending_station} → {item.receiving_station} · {item.requesting_officer_name} ·{' '}
                    <span className="tabular-nums">{item.request_date}</span>
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0 text-xs text-slate-500">
                  <span className="tabular-nums">
                    {item.responses.length} {lang === 'so' ? 'jawaab' : 'replies'}
                  </span>
                  <span className="px-3 py-1.5 border border-slate-200 rounded-lg font-semibold text-navy-900 bg-white">
                    {lang === 'so' ? 'Fur Diiwaanka' : 'Open Thread'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Request Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="bg-navy-900 px-6 py-4 text-white flex items-center justify-between sticky top-0 z-10">
              <h3 className="font-display font-bold text-base">
                {lang === 'so' ? 'Dir Codsi Saldhig Cusub' : 'New Inter-Station Request'}
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRequest} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Saldhigga Diraya' : 'Sending Station'}
                  </label>
                  {isSuper ? (
                    <select
                      value={reqForm.sending_station}
                      onChange={(e) => setReqForm({...reqForm, sending_station: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                    >
                      {stations.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      readOnly
                      value={reqForm.sending_station}
                      className="w-full px-3 py-2 border border-slate-200 bg-slate-100 rounded-lg text-xs text-slate-700"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Saldhigga Loo Dirayo *' : 'Receiving Station *'}
                  </label>
                  <select
                    required
                    value={reqForm.receiving_station}
                    onChange={(e) => setReqForm({...reqForm, receiving_station: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="">
                      {lang === 'so' ? '-- Dooro Saldhig --' : '-- Select Station --'}
                    </option>
                    {stations
                      .filter((s) => s.name !== reqForm.sending_station)
                      .map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name} ({s.region})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Lambarka Kiiska La Xiriira' : 'Related Case Number'}
                  </label>
                  <input
                    type="text"
                    value={reqForm.related_case_number}
                    onChange={(e) => setReqForm({...reqForm, related_case_number: e.target.value})}
                    placeholder="CASE-2026-0142"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Muhiimadda (Priority)' : 'Priority'}
                  </label>
                  <select
                    value={reqForm.priority}
                    onChange={(e) => setReqForm({...reqForm, priority: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Cinwaanka Codsiga *' : 'Subject *'}
                </label>
                <input
                  type="text"
                  required
                  value={reqForm.subject}
                  onChange={(e) => setReqForm({...reqForm, subject: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Faahfaahinta Codsiga *' : 'Official Message *'}
                </label>
                <textarea
                  required
                  rows={4}
                  value={reqForm.message}
                  onChange={(e) => setReqForm({...reqForm, message: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Lifaaqyo (PDF, JPG, PNG, WEBP)' : 'Supporting Attachments (PDF/Images)'}
                </label>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setReqFiles(Array.from(e.target.files || []))}
                  className="text-xs text-slate-600"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {lang === 'so' ? 'Jooji' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-gold-400" />
                  <span>{submitting ? '...' : lang === 'so' ? 'Dir Codsiga' : 'Send Request'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail / Workflow / Official Response Modal */}
      {selectedReq && (
        <div className="fixed inset-0 z-50 bg-navy-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="bg-navy-900 px-6 py-4 text-white flex items-center justify-between sticky top-0 z-10 gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs text-gold-400 tabular-nums">
                  {selectedReq.reference_number} · {selectedReq.status}
                </p>
                <h3 className="font-display font-bold text-base truncate">{selectedReq.subject}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canExport && (
                  <button
                    type="button"
                    onClick={() =>
                      exportInterStationCommunicationPdf({
                        branding,
                        request: selectedReq,
                        generatedBy: user.full_name,
                        token,
                      })
                    }
                    className="px-3 py-1.5 bg-gold-500 hover:bg-gold-400 text-navy-950 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'so' ? 'Daabac' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedReq(null)}
                  className="p-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Official Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
                <div>
                  <span className="text-slate-500 block">{lang === 'so' ? 'Saldhigga Diray' : 'Sending Station'}</span>
                  <span className="font-semibold text-navy-900">{selectedReq.sending_station}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{lang === 'so' ? 'Saldhigga Helay' : 'Receiving Station'}</span>
                  <span className="font-semibold text-navy-900">{selectedReq.receiving_station}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{lang === 'so' ? 'Sarkaalka Codsaday' : 'Requesting Officer'}</span>
                  <span className="font-semibold text-navy-900">{selectedReq.requesting_officer_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{lang === 'so' ? 'Lambarka Kiiska' : 'Related Case'}</span>
                  <span className="font-mono font-semibold text-navy-900 tabular-nums">
                    {selectedReq.related_case_number || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{lang === 'so' ? 'Taariikhda Codsiga' : 'Request Date'}</span>
                  <span className="font-mono text-slate-800 tabular-nums">{selectedReq.request_date}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{lang === 'so' ? 'Ansixinta Wadaagga' : 'Information Sharing'}</span>
                  <span className={`font-semibold ${selectedReq.approved_for_sharing ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {selectedReq.approved_for_sharing
                      ? `${lang === 'so' ? 'La Ansixiyay' : 'Approved'} (${selectedReq.approved_by})`
                      : lang === 'so'
                        ? 'Sugaya Ansixin'
                        : 'Pending Approval'}
                  </span>
                </div>
              </div>

              {/* Request Body */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="font-display font-bold text-xs uppercase tracking-wider text-navy-900">
                  {lang === 'so' ? '1. Faahfaahinta Codsiga' : '1. Official Request Message'}
                </h4>
                <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {selectedReq.message}
                </p>

                {selectedReq.attachments.filter((a) => !a.response_id).length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <p className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{lang === 'so' ? 'Lifaaqyada Codsiga' : 'Request Attachments'}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {selectedReq.attachments
                        .filter((a) => !a.response_id)
                        .map((att) => (
                          <button
                            key={att.id}
                            type="button"
                            disabled={!canDownload}
                            onClick={() => handleDownloadAttachment(att.id, att.file_name)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-navy-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{att.file_name}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Status Controls & Approve Sharing Gate */}
              {(isSuper || user.station === selectedReq.receiving_station || user.station === selectedReq.sending_station) && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {canEdit && (isSuper || user.station === selectedReq.receiving_station) && (
                      <>
                        {['Received', 'Under Review', 'Rejected', 'Closed'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={actionBusy || selectedReq.status === st}
                            onClick={() => handleStatusUpdate(selectedReq, st)}
                            className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            {st}
                          </button>
                        ))}
                      </>
                    )}
                    {canEdit && !isSuper && user.station === selectedReq.sending_station && selectedReq.status !== 'Closed' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleStatusUpdate(selectedReq, 'Closed')}
                        className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
                      >
                        {lang === 'so' ? 'Xir Codsiga' : 'Close Request'}
                      </button>
                    )}
                  </div>

                  {!selectedReq.approved_for_sharing &&
                    canApprove &&
                    (isSuper || user.station === selectedReq.receiving_station) && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleApproveSharing(selectedReq)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {lang === 'so' ? 'Ansixi Wadaagga Xogta' : 'Approve Information Sharing'}
                        </span>
                      </button>
                    )}
                </div>
              )}

              {/* Official Responses */}
              <div className="space-y-3">
                <h4 className="font-display font-bold text-xs uppercase tracking-wider text-navy-900">
                  {lang === 'so' ? '2. Jawaabaha Rasmiga ah' : '2. Official Station Responses'}
                </h4>

                {selectedReq.responses.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl p-4">
                    {selectedReq.approved_for_sharing || isSuper || user.station === selectedReq.receiving_station
                      ? lang === 'so'
                        ? 'Weli jawaab rasmi ah lagama helin.'
                        : 'No official response has been submitted yet.'
                      : lang === 'so'
                        ? 'Xogta jawaabta waxay furmi doontaa marka saldhigga helay uu ansixiyo wadaagga xogta.'
                        : 'Shared response details will become visible once information sharing is approved.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedReq.responses.map((resp) => {
                      const respAtts = selectedReq.attachments.filter((a) => a.response_id === resp.id);
                      return (
                        <div key={resp.id} className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-white">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-bold text-navy-800 tabular-nums">
                              {resp.reference_number} · {resp.responding_station}
                            </span>
                            <span className="text-slate-500 tabular-nums">
                              {resp.responding_officer_name} · {resp.response_date}
                            </span>
                          </div>
                          {resp.case_status && (
                            <p className="text-xs font-semibold text-navy-700">
                              {lang === 'so' ? 'Xaaladda Kiiska:' : 'Case Status:'} {resp.case_status}
                            </p>
                          )}
                          <p className="text-sm text-slate-800 whitespace-pre-wrap">{resp.message}</p>
                          <p className="text-xs text-slate-600 font-semibold pt-1 border-t border-slate-100">
                            {lang === 'so' ? 'Saxiixa Rasmiga ah:' : 'Authorized Signature:'} {resp.authorized_signature}
                          </p>
                          {respAtts.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {respAtts.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  disabled={!canDownload}
                                  onClick={() => handleDownloadAttachment(att.id, att.file_name)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-navy-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>{att.file_name}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Response Submission Form (Receiving Station or Super Admin) */}
              {canCreate && (isSuper || user.station === selectedReq.receiving_station) && (
                <form onSubmit={handleSendResponse} className="border border-navy-200 bg-slate-50 rounded-xl p-4 space-y-3">
                  <h4 className="font-display font-bold text-xs text-navy-900">
                    {lang === 'so' ? 'Dir Jawaab Rasmi ah' : 'Submit Official Station Response'}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'so' ? 'Xaaladda Kiiska' : 'Updated Case Status'}
                      </label>
                      <select
                        value={respForm.case_status}
                        onChange={(e) => setRespForm({...respForm, case_status: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs"
                      >
                        <option value="Under Investigation">Under Investigation</option>
                        <option value="Pending">Pending</option>
                        <option value="Transferred">Transferred</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'so' ? 'Saxiixa & Shaabadda Sarkaalka' : 'Authorized Signature'}
                      </label>
                      <input
                        type="text"
                        required
                        value={respForm.authorized_signature}
                        onChange={(e) => setRespForm({...respForm, authorized_signature: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs"
                      />
                    </div>
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={respForm.message}
                    onChange={(e) => setRespForm({...respForm, message: e.target.value})}
                    placeholder={
                      lang === 'so'
                        ? 'Qor jawaabta rasmiga ah ee kiiska ama macluumaadka saldhigga...'
                        : 'Write official response details...'
                    }
                    className="w-full px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-4">
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        onChange={(e) => setRespFiles(Array.from(e.target.files || []))}
                        className="text-xs text-slate-600"
                      />
                      {canApprove && !selectedReq.approved_for_sharing && (
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={respForm.approve_sharing}
                            onChange={(e) => setRespForm({...respForm, approve_sharing: e.target.checked})}
                          />
                          <span>
                            {lang === 'so' ? 'Ansixi wadaagga xogta isla mar ahaantaana' : 'Approve sharing on reply'}
                          </span>
                        </label>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 text-gold-400" />
                      <span>{actionBusy ? '...' : lang === 'so' ? 'Dir Jawaabta' : 'Submit Response'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
