import React, { useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit,
  Hammer,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { formatCurrency, generateSafeId, roundMoney, roundWeight } from '../lib/math';
import {
  generateBusinessReportPdf,
  generateKarigarJobSlipPdf,
  generateKarigarStatementPdf,
} from '../lib/pdfGenerator';
import { useApp } from '../context/AppContext';
import type { Karigar, KarigarJob, KarigarTransaction } from '../types/erp';

export const KarigarView: React.FC = () => {
  const {
    shop,
    user,
    userProfile,
    permissions,
    karigars,
    karigarJobs,
    karigarTransactions,
    language,
    notify,
    logAudit,
  } = useApp();

  const isHi = language === 'hi';

  const [selectedKarigar, setSelectedKarigar] = useState<Karigar | null>(null);
  const [karigarModal, setKarigarModal] = useState(false);
  const [editingKarigar, setEditingKarigar] = useState<Karigar | null>(null);
  const [jobModal, setJobModal] = useState(false);
  const [reconcileJob, setReconcileJob] = useState<KarigarJob | null>(null);
  const [salaryKarigar, setSalaryKarigar] = useState<Karigar | null>(null);

  // Add / Edit Karigar Form
  const [kName, setKName] = useState('');
  const [kPhone, setKPhone] = useState('');
  const [kSpecialty, setKSpecialty] = useState(isHi ? 'कारीगरी और ब्राइडल सेट' : 'Filigree & Bridal Sets');
  const [kAddress, setKAddress] = useState('');

  // Salary & Advance Payout Form
  const [salaryAmount, setSalaryAmount] = useState('');
  const [salaryMode, setSalaryMode] = useState(isHi ? 'नकद (Cash)' : 'Cash');
  const [salaryNotes, setSalaryNotes] = useState('');

  // Issue Metal Job Form
  const [jobRef, setJobRef] = useState('');
  const [metalType, setMetalType] = useState(isHi ? 'सोना (Gold)' : 'Gold');
  const [purity, setPurity] = useState('22K');
  const [weightIssued, setWeightIssued] = useState('20.000');
  const [labourCharges, setLabourCharges] = useState('4500');
  const [jobNotes, setJobNotes] = useState('');

  // Reconcile Return Form
  const [retWeight, setRetWeight] = useState('');
  const [retWastage, setRetWastage] = useState('');
  const [retPaid, setRetPaid] = useState('');
  const [approveDiscrepancy, setApproveDiscrepancy] = useState(false);

  const activeKarigar = useMemo(
    () =>
      selectedKarigar
        ? karigars.find((k) => k.id === selectedKarigar.id) || selectedKarigar
        : null,
    [karigars, selectedKarigar]
  );

  const activeJobs = useMemo(
    () =>
      activeKarigar
        ? karigarJobs.filter((j) => j.karigarId === activeKarigar.id)
        : karigarJobs,
    [activeKarigar, karigarJobs]
  );

  const activeTransactions = useMemo(
    () =>
      activeKarigar
        ? karigarTransactions.filter((t) => t.karigarId === activeKarigar.id)
        : karigarTransactions,
    [activeKarigar, karigarTransactions]
  );

  const openAddKarigarModal = () => {
    setEditingKarigar(null);
    setKName('');
    setKPhone('');
    setKSpecialty(isHi ? 'कारीगरी और ब्राइडल सेट' : 'Filigree & Bridal Sets');
    setKAddress('');
    setKarigarModal(true);
  };

  const openEditKarigarModal = (k: Karigar, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingKarigar(k);
    setKName(k.name);
    setKPhone(k.phone);
    setKSpecialty(k.specialty || (isHi ? 'सुनार' : 'Goldsmith'));
    setKAddress(k.address || '');
    setKarigarModal(true);
  };

  const handleSaveKarigar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop?.id || !kName.trim() || !kPhone.trim()) return;

    if (editingKarigar) {
      try {
        await updateDoc(doc(db, 'shops', shop.id, 'karigars', editingKarigar.id), {
          name: kName.trim().slice(0, 120),
          phone: kPhone.trim().slice(0, 30),
          specialty: kSpecialty.trim().slice(0, 120),
          address: kAddress.trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
        await logAudit({
          action: 'UPDATE_KARIGAR',
          module: 'karigars',
          entityId: editingKarigar.id,
          summary: `Updated karigar profile: ${kName.trim()}`,
        });
        notify({ type: 'success', title: isHi ? `कारीगर ${kName.trim()} अपडेट किया गया` : `Karigar ${kName.trim()} updated` });
        setKarigarModal(false);
        setEditingKarigar(null);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `shops/${shop.id}/karigars/${editingKarigar.id}`);
      }
    } else {
      const id = generateSafeId('kar');
      try {
        await setDoc(doc(db, 'shops', shop.id, 'karigars', id), {
          id,
          shopId: shop.id,
          name: kName.trim().slice(0, 120),
          phone: kPhone.trim().slice(0, 30),
          specialty: kSpecialty.trim().slice(0, 120),
          address: kAddress.trim().slice(0, 300),
          totalIssuedWeight: 0,
          totalReturnedWeight: 0,
          balanceLabourDue: 0,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logAudit({
          action: 'CREATE_KARIGAR',
          module: 'karigars',
          entityId: id,
          summary: `Added karigar artisan: ${kName.trim()}`,
        });
        notify({ type: 'success', title: isHi ? `कारीगर ${kName.trim()} जोड़ा गया` : `Karigar ${kName.trim()} added` });
        setKarigarModal(false);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `shops/${shop.id}/karigars/${id}`);
      }
    }
  };

  const handleDeleteKarigar = async (k: Karigar, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!shop?.id) return;
    if (k.balanceLabourDue > 0) {
      notify({
        type: 'error',
        title: isHi ? 'बकाया मजدूरी होने पर कारीगर को नहीं हटा सकते' : 'Cannot delete karigar with pending labour due',
        description: isHi ? `पहले ${formatCurrency(k.balanceLabourDue, shop.currency)} का बकाया भुगतान करें।` : `Settle remaining labour balance of ${formatCurrency(k.balanceLabourDue, shop.currency)} first.`,
      });
      return;
    }
    if (!window.confirm(isHi ? `क्या आप कारीगर ${k.name} को हटाना चाहते हैं?` : `Are you sure you want to delete artisan ${k.name}?`)) return;

    try {
      await deleteDoc(doc(db, 'shops', shop.id, 'karigars', k.id));
      if (activeKarigar?.id === k.id) setSelectedKarigar(null);
      await logAudit({
        action: 'DELETE_KARIGAR',
        module: 'karigars',
        entityId: k.id,
        summary: `Deleted karigar artisan: ${k.name}`,
      });
      notify({ type: 'success', title: isHi ? `कारीगर ${k.name} हटा दिया गया` : `Artisan ${k.name} deleted` });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `shops/${shop.id}/karigars/${k.id}`);
    }
  };

  const handleSaveSalaryPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop?.id || !user || !salaryKarigar) return;
    const amt = roundMoney(parseFloat(salaryAmount) || 0);
    if (amt <= 0) {
      notify({ type: 'error', title: isHi ? 'भुगतान राशि शून्य से अधिक होनी चाहिए' : 'Payout amount must be greater than zero' });
      return;
    }

    const txId = generateSafeId('ktax');
    try {
      await runTransaction(db, async (tx) => {
        const kRef = doc(db, 'shops', shop.id, 'karigars', salaryKarigar.id);
        const kSnap = await tx.get(kRef);
        if (!kSnap.exists()) throw new Error('Karigar missing');
        const kData = kSnap.data() as Karigar;

        const nextDue = roundMoney(Math.max(0, kData.balanceLabourDue - amt));
        tx.update(kRef, {
          balanceLabourDue: nextDue,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'shops', shop.id, 'karigarTransactions', txId), {
          id: txId,
          shopId: shop.id,
          karigarId: salaryKarigar.id,
          karigarName: salaryKarigar.name,
          entryType: 'salary_payout',
          amount: amt,
          paymentMode: salaryMode,
          notes: (salaryNotes.trim() || (isHi ? 'वेतन / एडवांस भुगतान' : 'Salary / Advance Payout')).slice(0, 300),
          actorUid: user.uid,
          createdAt: serverTimestamp(),
        });
      });

      await logAudit({
        action: 'KARIGAR_SALARY_PAYOUT',
        module: 'karigars',
        entityId: salaryKarigar.id,
        summary: `Paid salary/advance ${formatCurrency(amt, shop.currency)} to ${salaryKarigar.name} via ${salaryMode}`,
      });
      notify({ type: 'success', title: isHi ? `${salaryKarigar.name} को ${formatCurrency(amt, shop.currency)} वेतन भुगतान दर्ज हुआ` : `Salary payout of ${formatCurrency(amt, shop.currency)} recorded for ${salaryKarigar.name}` });
      setSalaryKarigar(null);
      setSalaryAmount('');
      setSalaryNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shops/${shop.id}/karigars/${salaryKarigar.id}`);
    }
  };

  const handleIssueMetalJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop?.id || !user || !activeKarigar) return;
    const issued = roundWeight(parseFloat(weightIssued) || 0);
    const labour = roundMoney(parseFloat(labourCharges) || 0);
    if (issued <= 0) {
      notify({ type: 'error', title: isHi ? 'जारी किया गया वजन शून्य से अधिक होना चाहिए' : 'Issued weight must be greater than zero' });
      return;
    }

    const jobId = generateSafeId('kjob');
    const refStr = jobRef.trim() || `KJ-${Date.now().toString().slice(-5)}`;
    try {
      await runTransaction(db, async (tx) => {
        const kRef = doc(db, 'shops', shop.id, 'karigars', activeKarigar.id);
        const kSnap = await tx.get(kRef);
        if (!kSnap.exists()) throw new Error('Karigar missing');
        const kData = kSnap.data() as Karigar;

        tx.set(doc(db, 'shops', shop.id, 'karigarJobs', jobId), {
          id: jobId,
          shopId: shop.id,
          karigarId: activeKarigar.id,
          karigarName: activeKarigar.name,
          jobRef: refStr,
          metalType,
          purity,
          weightIssued: issued,
          weightReturned: 0,
          wastageRecorded: 0,
          discrepancyWeight: 0,
          labourCharges: labour,
          amountPaid: 0,
          paymentStatus: 'unpaid',
          status: 'issued',
          notes: jobNotes.trim(),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(kRef, {
          totalIssuedWeight: roundWeight(kData.totalIssuedWeight + issued),
          balanceLabourDue: roundMoney(kData.balanceLabourDue + labour),
          updatedAt: serverTimestamp(),
        });
      });

      await logAudit({
        action: 'KARIGAR_METAL_ISSUED',
        module: 'karigars',
        entityId: jobId,
        summary: `Issued ${issued}g (${metalType} ${purity}) to ${activeKarigar.name} · ${refStr}`,
      });
      notify({ type: 'success', title: isHi ? `${activeKarigar.name} को धातु जारी की गई` : `Metal issued to ${activeKarigar.name}` });
      setJobModal(false);
      setJobRef('');
      setJobNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `shops/${shop.id}/karigarJobs/${jobId}`);
    }
  };

  const handleReconcileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop?.id || !user || !reconcileJob) return;

    const returned = roundWeight(parseFloat(retWeight) || 0);
    const wastage = roundWeight(parseFloat(retWastage) || 0);
    const paidNow = roundMoney(parseFloat(retPaid) || 0);
    const discrepancy = roundWeight(
      reconcileJob.weightIssued - (returned + wastage)
    );
    const hasDiscrepancy = Math.abs(discrepancy) > 0.005;

    if (hasDiscrepancy && !approveDiscrepancy) {
      notify({
        type: 'error',
        title: isHi ? `${discrepancy.toFixed(3)} ग्राम वजन का अंतर (Discrepancy) पाया गया` : `Weight discrepancy of ${discrepancy.toFixed(3)}g detected`,
        description: isHi ? 'कृपया अंतर की समीक्षा चेकबॉक्स चुनें या वापस वजन/घटाई की जाँच करें।' : 'Authorize the discrepancy review checkbox or adjust weight returned/wastage.',
      });
      return;
    }

    const nextStatus: KarigarJob['status'] =
      hasDiscrepancy && !permissions.canEditRates
        ? 'discrepancy_review'
        : 'reconciled';

    const actorName = userProfile?.displayName || user.displayName || user.email || 'Manager';

    try {
      await runTransaction(db, async (tx) => {
        const jRef = doc(db, 'shops', shop.id, 'karigarJobs', reconcileJob.id);
        const kRef = doc(db, 'shops', shop.id, 'karigars', reconcileJob.karigarId);
        const kSnap = await tx.get(kRef);
        if (!kSnap.exists()) throw new Error('Karigar missing');
        const kData = kSnap.data() as Karigar;

        const prevRet = reconcileJob.weightReturned || 0;
        const prevPaid = reconcileJob.amountPaid || 0;
        const totalPaid = roundMoney(prevPaid + paidNow);
        const payStatus: KarigarJob['paymentStatus'] =
          totalPaid >= reconcileJob.labourCharges
            ? 'paid'
            : totalPaid > 0
              ? 'partial'
              : 'unpaid';

        tx.update(jRef, {
          weightReturned: returned,
          wastageRecorded: wastage,
          discrepancyWeight: discrepancy,
          discrepancyApprovedBy: hasDiscrepancy ? actorName : '',
          amountPaid: totalPaid,
          paymentStatus: payStatus,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });

        tx.update(kRef, {
          totalReturnedWeight: roundWeight(
            Math.max(0, kData.totalReturnedWeight - prevRet + returned)
          ),
          balanceLabourDue: roundMoney(
            Math.max(0, kData.balanceLabourDue - paidNow)
          ),
          updatedAt: serverTimestamp(),
        });
      });

      await logAudit({
        action: 'KARIGAR_RECONCILE',
        module: 'karigars',
        entityId: reconcileJob.id,
        summary: `Reconciled ${reconcileJob.jobRef}: Returned ${returned}g, Wastage ${wastage}g, Discrepancy ${discrepancy}g`,
      });
      setReconcileJob(null);
      notify({
        type: nextStatus === 'discrepancy_review' ? 'info' : 'success',
        title: isHi ? `जॉब ${reconcileJob.jobRef} मिलान सफल` : `Job ${reconcileJob.jobRef} ${nextStatus.replace('_', ' ')}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shops/${shop.id}/karigarJobs/${reconcileJob.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold">
            {isHi ? 'कारीगर प्रबंधन, वेतन एवं धातु मिलान' : 'Karigar Management, Salary & Metal Reconciliation'}
          </h1>
          <p className="text-xs text-[#6F6A62] dark:text-[#A49D92] mt-1">
            {isHi
              ? 'कारीगर प्रोफाइल प्रबंधित करें, सोने-चांदी के जॉब जारी करें, वेतन और एडवांस भुगतान दें, तथा वजन व मजदूरी का मिलान करें।'
              : 'Manage artisan profiles, issue gold/silver jobs, disburse salary & advances, and reconcile weights & labour dues.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {shop && (
            <button
              type="button"
              onClick={() =>
                generateBusinessReportPdf(
                  activeKarigar
                    ? (isHi ? `कारीगर जॉब — ${activeKarigar.name}` : `Karigar Jobs — ${activeKarigar.name}`)
                    : (isHi ? 'सभी कारीगर धातु जॉब रिपोर्ट' : 'All Karigar Metal Jobs'),
                  isHi
                    ? ['जॉब संदर्भ', 'कारीगर', 'धातु और शुद्धता', 'जारी वजन', 'वापस वजन', 'घटाई', 'अंतर', 'मजदूरी', 'स्थिति']
                    : ['Job Ref', 'Karigar', 'Metal & Purity', 'Issued', 'Returned', 'Wastage', 'Discrepancy', 'Labour', 'Status'],
                  activeJobs.map((j) => [
                    j.jobRef,
                    j.karigarName,
                    `${j.metalType} ${j.purity}`,
                    `${j.weightIssued.toFixed(3)}g`,
                    `${j.weightReturned.toFixed(3)}g`,
                    `${j.wastageRecorded.toFixed(3)}g`,
                    `${(j.discrepancyWeight ?? 0).toFixed(3)}g`,
                    formatCurrency(j.labourCharges, shop.currency),
                    j.status.replace(/_/g, ' ').toUpperCase(),
                  ]),
                  shop
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-white dark:bg-[#171614] text-xs font-medium hover:border-[#9E7430] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#9E7430]" />
              {isHi ? 'जॉब रिपोर्ट PDF' : 'Jobs PDF'}
            </button>
          )}
          <button
            type="button"
            onClick={openAddKarigarModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#141311] dark:bg-[#CFA75E] text-white dark:text-[#141311] text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {isHi ? 'नया कारीगर जोड़ें' : 'Add Karigar'}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Karigar List */}
        <div className="lg:col-span-4 bg-white dark:bg-[#171614] border border-[#E7E1D6] dark:border-[#2A2722] rounded-xl divide-y divide-[#E7E1D6] dark:divide-[#2A2722]">
          <div className="p-4 flex items-center justify-between">
            <span className="text-xs font-semibold">{isHi ? `कारीगर (${karigars.length})` : `Artisans (${karigars.length})`}</span>
            {activeKarigar && (
              <button
                type="button"
                onClick={() => setSelectedKarigar(null)}
                className="text-[11px] text-[#9E7430] hover:underline cursor-pointer"
              >
                {isHi ? 'सभी जॉब्स देखें' : 'Show All Jobs'}
              </button>
            )}
          </div>
          {karigars.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8A8378]">
              <Hammer className="w-6 h-6 mx-auto mb-2 text-[#9E7430]" />
              {isHi ? 'धातु और वेतन ट्रैक करने के लिए पहला कारीगर जोड़ें।' : 'Add your first karigar to track metal issued and salary due.'}
            </div>
          ) : (
            karigars.map((k) => {
              const selected = activeKarigar?.id === k.id;
              return (
                <div
                  key={k.id}
                  onClick={() => setSelectedKarigar(k)}
                  className={`w-full p-4 text-left cursor-pointer transition ${
                    selected ? 'bg-[#FAF8F4] dark:bg-[#1E1C19]' : 'hover:bg-[#FAF8F4]/50'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-sm font-semibold">{k.name}</p>
                      <p className="text-[11px] text-[#6F6A62]">
                        {k.phone} · {k.specialty || (isHi ? 'सुनार' : 'Goldsmith')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => openEditKarigarModal(k, e)}
                        title={isHi ? 'संपादित करें' : 'Edit Karigar'}
                        className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 text-[#6F6A62] hover:text-[#141311] dark:hover:text-white"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteKarigar(k, e)}
                        title={isHi ? 'हटाएं' : 'Delete Karigar'}
                        className="p-1 rounded hover:bg-red-50 text-red-600 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-between items-center mt-2">
                    <span className="font-mono text-xs text-amber-700 dark:text-amber-400">
                      {isHi ? 'बकाया मजदूरी' : 'Labour Due'} {formatCurrency(k.balanceLabourDue, shop?.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSalaryKarigar(k);
                        setSalaryAmount(String(k.balanceLabourDue > 0 ? k.balanceLabourDue : ''));
                        setSalaryMode(isHi ? 'नकद (Cash)' : 'Cash');
                        setSalaryNotes('');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-medium hover:bg-amber-500/25"
                    >
                      <Wallet className="w-3 h-3" /> {isHi ? 'वेतन दें' : 'Pay Salary'}
                    </button>
                  </div>
                  <div className="flex gap-4 mt-2 text-[11px] font-mono text-[#6F6A62]">
                    <span>{isHi ? 'जारी:' : 'Issued:'} {k.totalIssuedWeight.toFixed(3)}g</span>
                    <span>{isHi ? 'वापस:' : 'Returned:'} {k.totalReturnedWeight.toFixed(3)}g</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Reconciliation Jobs Table */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white dark:bg-[#171614] border border-[#E7E1D6] dark:border-[#2A2722] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">
                  {activeKarigar
                    ? `${activeKarigar.name} — ${isHi ? 'धातु एवं कार्य लेज़र' : 'Metal & Work Ledger'}`
                    : (isHi ? 'सभी कारीगर धातु जॉब्स' : 'All Karigar Metal Jobs')}
                </h2>
              </div>
              {activeKarigar && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSalaryKarigar(activeKarigar);
                      setSalaryAmount(String(activeKarigar.balanceLabourDue > 0 ? activeKarigar.balanceLabourDue : ''));
                      setSalaryMode(isHi ? 'नकद (Cash)' : 'Cash');
                      setSalaryNotes('');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-600/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-medium cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" /> {isHi ? 'वेतन / एडवांस भुगतान दें' : 'Pay Salary / Advance'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      shop &&
                      generateKarigarStatementPdf(activeKarigar, activeJobs, shop)
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] text-xs cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> {isHi ? 'विवरण PDF' : 'Statement PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setJobModal(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#141311] dark:bg-[#CFA75E] text-white dark:text-[#141311] text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> {isHi ? 'धातु जॉब जारी करें' : 'Issue Metal Job'}
                  </button>
                </div>
              )}
            </div>

            {activeJobs.length === 0 ? (
              <p className="text-xs text-[#8A8378] py-10 text-center">
                {activeKarigar
                  ? (isHi ? 'इस कारीगर को अभी कोई धातु जॉब जारी नहीं किया गया है।' : 'No metal jobs issued to this karigar yet.')
                  : (isHi ? 'कारीगर चुनें या धातु जॉब्स देखें।' : 'Select a karigar to issue metal or view all jobs once created.')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E1D6] dark:border-[#2A2722] text-[#6F6A62]">
                      <th className="text-left py-2">{isHi ? 'जॉब संदर्भ' : 'Job Ref'}</th>
                      <th className="text-left py-2">{isHi ? 'कारीगर' : 'Karigar'}</th>
                      <th className="text-right py-2">{isHi ? 'जारी वजन' : 'Issued'}</th>
                      <th className="text-right py-2">{isHi ? 'वापस वजन' : 'Returned'}</th>
                      <th className="text-right py-2">{isHi ? 'घटाई (Wastage)' : 'Wastage'}</th>
                      <th className="text-right py-2">{isHi ? 'अंतर' : 'Diff'}</th>
                      <th className="text-right py-2">{isHi ? 'मजदूरी' : 'Labour'}</th>
                      <th className="text-right py-2">{isHi ? 'स्थिति / कार्रवाई' : 'Status / Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E1D6] dark:divide-[#2A2722]">
                    {activeJobs.map((j) => (
                      <tr key={j.id}>
                        <td className="py-2.5 font-mono font-medium">
                          {j.jobRef}
                          <p className="text-[11px] text-[#6F6A62]">
                            {j.metalType} {j.purity}
                          </p>
                        </td>
                        <td className="py-2.5">{j.karigarName}</td>
                        <td className="py-2.5 text-right font-mono">{j.weightIssued.toFixed(3)}g</td>
                        <td className="py-2.5 text-right font-mono">{j.weightReturned.toFixed(3)}g</td>
                        <td className="py-2.5 text-right font-mono">{j.wastageRecorded.toFixed(3)}g</td>
                        <td className="py-2.5 text-right font-mono">
                          {j.discrepancyWeight ? (
                            <span className="text-amber-700 dark:text-amber-400">
                              {j.discrepancyWeight.toFixed(3)}g
                            </span>
                          ) : (
                            '0.000g'
                          )}
                        </td>
                        <td className="py-2.5 text-right font-mono">
                          {formatCurrency(j.labourCharges, shop?.currency)}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {j.status === 'reconciled' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-[11px] uppercase">
                                <CheckCircle2 className="w-3 h-3" /> {isHi ? 'मिलान हो गया' : 'Reconciled'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setReconcileJob(j);
                                  setRetWeight(String(j.weightReturned || j.weightIssued));
                                  setRetWastage(String(j.wastageRecorded || 0));
                                  setRetPaid(String(Math.max(0, j.labourCharges - (j.amountPaid || 0))));
                                  setApproveDiscrepancy(false);
                                }}
                                className="px-2.5 py-1 rounded bg-[#9E7430]/15 text-[#9E7430] font-medium cursor-pointer"
                              >
                                {isHi ? 'मिलान करें' : 'Reconcile'}
                              </button>
                            )}
                            {shop && (
                              <button
                                type="button"
                                onClick={() => generateKarigarJobSlipPdf(j, shop)}
                                title={isHi ? 'जॉब स्लिप PDF डाउनलोड करें' : 'Download Job Slip PDF'}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D8CEBE] dark:border-[#342F28] hover:border-[#9E7430] cursor-pointer"
                              >
                                <Download className="w-3 h-3 text-[#9E7430]" /> PDF
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Karigar Salary & Payout History Table */}
          <div className="bg-white dark:bg-[#171614] border border-[#E7E1D6] dark:border-[#2A2722] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold">
              {activeKarigar
                ? `${activeKarigar.name} — ${isHi ? 'वेतन एवं भुगतान इतिहास' : 'Salary & Payout History'}`
                : (isHi ? 'सभी कारीगरों का वेतन एवं भुगतान इतिहास' : 'All Karigar Salary & Payout History')}
            </h2>
            {activeTransactions.length === 0 ? (
              <p className="text-xs text-[#8A8378] py-6 text-center">
                {isHi ? 'अभी तक कोई वेतन भुगतान रिकॉर्ड नहीं किया गया है।' : 'No salary or advance payout records yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E1D6] dark:border-[#2A2722] text-[#6F6A62]">
                      <th className="text-left py-2">{isHi ? 'कारीगर' : 'Karigar'}</th>
                      <th className="text-left py-2">{isHi ? 'प्रकार' : 'Type'}</th>
                      <th className="text-right py-2">{isHi ? 'राशि' : 'Amount'}</th>
                      <th className="text-left py-2">{isHi ? 'भुगतान माध्यम' : 'Mode'}</th>
                      <th className="text-left py-2">{isHi ? 'टिप्पणी' : 'Notes'}</th>
                      <th className="text-left py-2">{isHi ? 'दिनांक' : 'Date'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E1D6] dark:divide-[#2A2722]">
                    {activeTransactions.map((txItem) => (
                      <tr key={txItem.id}>
                        <td className="py-2.5 font-medium">{txItem.karigarName}</td>
                        <td className="py-2.5 uppercase text-[11px] text-amber-800 dark:text-amber-300">
                          {txItem.entryType === 'salary_payout' ? (isHi ? 'वेतन भुगतान' : 'Salary Payout') : txItem.entryType}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold">
                          {formatCurrency(txItem.amount, shop?.currency)}
                        </td>
                        <td className="py-2.5">{txItem.paymentMode}</td>
                        <td className="py-2.5 text-[#6F6A62]">{txItem.notes || '—'}</td>
                        <td className="py-2.5 text-[#6F6A62] font-mono text-[11px]">
                          {txItem.createdAt && typeof (txItem.createdAt as { toDate?: () => Date }).toDate === 'function'
                            ? (txItem.createdAt as { toDate: () => Date }).toDate().toLocaleString()
                            : new Date().toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit Karigar Modal */}
      {karigarModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#171614] border border-[#E7E1D6] dark:border-[#2A2722] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">
                {editingKarigar ? (isHi ? 'कारीगर प्रोफाइल संपादित करें' : 'Edit Karigar Profile') : (isHi ? 'नया कारीगर जोड़ें' : 'Add Karigar Profile')}
              </h3>
              <button type="button" onClick={() => setKarigarModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveKarigar} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">{isHi ? 'कारीगर का नाम *' : 'Artisan Name *'}</label>
                <input type="text" required value={kName} onChange={(e) => setKName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent" />
              </div>
              <div>
                <label className="block font-medium mb-1">{isHi ? 'फ़ोन नंबर *' : 'Phone *'}</label>
                <input type="tel" required value={kPhone} onChange={(e) => setKPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">{isHi ? 'विशेषज्ञता' : 'Specialty'}</label>
                <input type="text" value={kSpecialty} onChange={(e) => setKSpecialty(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent" />
              </div>
              <div>
                <label className="block font-medium mb-1">{isHi ? 'कार्यशाला का पता' : 'Workshop Address'}</label>
                <input type="text" value={kAddress} onChange={(e) => setKAddress(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setKarigarModal(false)} className="px-4 py-2 rounded-lg border cursor-pointer">
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#141311] dark:bg-[#CFA75E] text-white dark:text-[#141311] font-medium cursor-pointer">
                  {editingKarigar ? (isHi ? 'अपडेट करें' : 'Update Karigar') : (isHi ? 'सहेजें' : 'Save Karigar')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Karigar Salary & Advance Payout Modal */}
      {salaryKarigar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#171614] border border-[#E7E1D6] dark:border-[#2A2722] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">
                {isHi ? 'वेतन / एडवांस भुगतान · ' : 'Pay Salary / Advance · '}{salaryKarigar.name}
              </h3>
              <button type="button" onClick={() => setSalaryKarigar(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#6F6A62]">
              {isHi ? 'वर्तमान बकाया मजदूरी:' : 'Current Balance Labour Due:'}{' '}
              <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                {formatCurrency(salaryKarigar.balanceLabourDue, shop?.currency)}
              </span>
            </p>
            <form onSubmit={handleSaveSalaryPayout} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">{isHi ? `भुगतान राशि (${shop?.currency || 'INR'}) *` : `Payout Amount (${shop?.currency || 'INR'}) *`}</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={salaryAmount}
                  onChange={(e) => setSalaryAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent font-mono"
                  placeholder="5000"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">{isHi ? 'भुगतान माध्यम' : 'Payment Mode'}</label>
                <select
                  value={salaryMode}
                  onChange={(e) => setSalaryMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent"
                >
                  <option value="Cash">{isHi ? 'नकद (Cash)' : 'Cash'}</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">{isHi ? 'बैंक ट्रांसफर' : 'Bank Transfer'}</option>
                  <option value="Cheque">{isHi ? 'चेक' : 'Cheque'}</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">{isHi ? 'टिप्पणी / संदर्भ' : 'Notes / Reference'}</label>
                <input
                  type="text"
                  value={salaryNotes}
                  onChange={(e) => setSalaryNotes(e.target.value)}
                  placeholder={isHi ? 'साप्ताहिक वेतन / एडवांस' : 'Weekly salary / Advance against festival'}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSalaryKarigar(null)} className="px-4 py-2 rounded-lg border cursor-pointer">
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#141311] dark:bg-[#CFA75E] text-white dark:text-[#141311] font-medium cursor-pointer">
                  {isHi ? 'वेतन भुगतान करें' : 'Disburse Salary Payout'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Metal Job Modal */}
      {jobModal && activeKarigar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#171614] border border-[#E7E1D6] dark:border-[#2A2722] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">
                {isHi ? 'धातु जारी करें · ' : 'Issue Metal · '}{activeKarigar.name}
              </h3>
              <button type="button" onClick={() => setJobModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleIssueMetalJob} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">{isHi ? 'जॉब / डिज़ाइन संदर्भ' : 'Design / Job Reference'}</label>
                <input type="text" value={jobRef} onChange={(e) => setJobRef(e.target.value)} placeholder="Bridal Necklace #12" className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">{isHi ? 'धातु' : 'Metal'}</label>
                  <input type="text" value={metalType} onChange={(e) => setMetalType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent" />
                </div>
                <div>
                  <label className="block font-medium mb-1">{isHi ? 'शुद्धता' : 'Purity'}</label>
                  <input type="text" value={purity} onChange={(e) => setPurity(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">{isHi ? 'जारी वजन (ग्राम) *' : 'Weight Issued (g) *'}</label>
                  <input type="number" step="0.001" required value={weightIssued} onChange={(e) => setWeightIssued(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">{isHi ? 'मजदूरी शुल्क *' : 'Labour Charges *'}</label>
                  <input type="number" step="0.01" required value={labourCharges} onChange={(e) => setLabourCharges(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">{isHi ? 'टिप्पणी' : 'Notes'}</label>
                <input type="text" value={jobNotes} onChange={(e) => setJobNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setJobModal(false)} className="px-4 py-2 rounded-lg border cursor-pointer">
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#141311] dark:bg-[#CFA75E] text-white dark:text-[#141311] font-medium cursor-pointer">
                  {isHi ? 'धातु जारी करें' : 'Issue Metal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reconcile Metal Return Modal */}
      {reconcileJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#171614] border border-[#E7E1D6] dark:border-[#2A2722] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">
                {isHi ? 'मिलान करें · ' : 'Reconcile '}{reconcileJob.jobRef}
              </h3>
              <button type="button" onClick={() => setReconcileJob(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#6F6A62]">
              {isHi ? 'धातु जारी वजन:' : 'Metal Issued:'} <span className="font-mono font-semibold">{reconcileJob.weightIssued.toFixed(3)}g</span> · {isHi ? 'बकाया मजदूरी:' : 'Labour Due:'} <span className="font-mono font-semibold">{formatCurrency(reconcileJob.labourCharges - (reconcileJob.amountPaid || 0), shop?.currency)}</span>
            </p>
            <form onSubmit={handleReconcileSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">{isHi ? 'वापस वजन (ग्राम)' : 'Weight Returned (g)'}</label>
                  <input type="number" step="0.001" required value={retWeight} onChange={(e) => setRetWeight(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">{isHi ? 'घटाई (Wastage) (ग्राम)' : 'Wastage Recorded (g)'}</label>
                  <input type="number" step="0.001" required value={retWastage} onChange={(e) => setRetWastage(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">{isHi ? 'अब भुगतान करें' : 'Labour Payout Now'}</label>
                <input type="number" step="0.01" value={retPaid} onChange={(e) => setRetPaid(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#D8CEBE] dark:border-[#342F28] bg-transparent font-mono" />
              </div>

              {Math.abs(
                reconcileJob.weightIssued -
                  ((parseFloat(retWeight) || 0) + (parseFloat(retWastage) || 0))
              ) > 0.005 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 space-y-2">
                  <p className="font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    {isHi ? 'वजन का अंतर (Discrepancy):' : 'Discrepancy:'}{' '}
                    {(
                      reconcileJob.weightIssued -
                      ((parseFloat(retWeight) || 0) + (parseFloat(retWastage) || 0))
                    ).toFixed(3)}
                    g
                  </p>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={approveDiscrepancy}
                      onChange={(e) => setApproveDiscrepancy(e.target.checked)}
                      className="mt-0.5 accent-[#9E7430]"
                    />
                    <span>{isHi ? 'ऑडिट ट्रेल के तहत इस वजन के अंतर को स्वीकृत और लॉग करें।' : 'Log and approve this weight discrepancy under audit trail.'}</span>
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReconcileJob(null)} className="px-4 py-2 rounded-lg border cursor-pointer">
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#141311] dark:bg-[#CFA75E] text-white dark:text-[#141311] font-medium cursor-pointer">
                  {isHi ? 'मिलान सहेजें' : 'Save Reconciliation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
