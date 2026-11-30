'use client';
import { useCanWrite } from '@/components/session-provider';
import { useEffect, useState } from 'react';
import Header from '@/components/navbar';

// Utility to format date to YYYY-MM-DD
function formatDate(d) {
	if (typeof d === 'string') return d;
	const year = d.getFullYear();
	const month = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

function computeDayType(dateStr) {
	const d = new Date(dateStr + 'T00:00:00');
	const day = d.getUTCDay();
	if (day === 6) return 'SUNDAY';
	if (day === 5) return 'SATURDAY';
	return 'WEEKDAY';
}

export default function DailyDistributionsPage() {
	const canWrite = useCanWrite();
	const [shops, setShops] = useState([]);
	const [selectedShop, setSelectedShop] = useState('');
	const [date, setDate] = useState(formatDate(new Date()));
	const [dataLoading, setDataLoading] = useState(false);
	const [rules, setRules] = useState([]); // effective rules
	const [mode, setMode] = useState('general'); // 'general' | 'date-specific' | 'general-edit'
	const [dayType, setDayType] = useState(computeDayType(formatDate(new Date())));
	const [editing, setEditMode] = useState(false);
	const editMode = canWrite && editing;
	const [editingQuantities, setEditingQuantities] = useState({});
	const [holidayOverride, setHolidayOverride] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState(null);
	const [success, setSuccess] = useState(null);
	// General rules editing state
	const [editModeType, setEditModeType] = useState('date'); // 'date' | 'general'
	const [generalDayType, setGeneralDayType] = useState('WEEKDAY');
	// Copy from previous date state
	const [showCopyModal, setShowCopyModal] = useState(false);
	const [copyFromDate, setCopyFromDate] = useState('');
	const [loadingCopy, setLoadingCopy] = useState(false);
	// Bulk copy (all shops) state
	const [showBulkModal, setShowBulkModal] = useState(false);
	const [bulkMode, setBulkMode] = useState(false);
	const [bulkFromDate, setBulkFromDate] = useState('');
	const [bulkToDate, setBulkToDate] = useState(formatDate(new Date()));
	const [bulkIndex, setBulkIndex] = useState(0);
	const [bulkDrafts, setBulkDrafts] = useState({});
	const [bulkSaveStatus, setBulkSaveStatus] = useState({});

	// Fetch shops on mount
	useEffect(() => {
		const fetchShops = async () => {
			try {
				const res = await fetch('/api/shops');
				if (!res.ok) throw new Error('Failed to load shops');
				const data = await res.json();
				// Assume API returns an array of shops; filter active if property exists
				const active = Array.isArray(data) ? data.filter(s => s.active !== 0 && s.active !== false) : [];
				setShops(active);
				if (active.length > 0) setSelectedShop(String(active[0].id));
			} catch (e) {
				setError(e.message);
			}
		};
		fetchShops();
	}, []);

	// Fetch rules depending on editing mode and selections
	useEffect(() => {
		if (!selectedShop) return;
		if (bulkMode) return;
		const fetchRules = async () => {
			setDataLoading(true);
			setError(null);
			try {
				let url;
				if (editModeType === 'general') {
					url = `/api/daily_distributions?shop_id=${selectedShop}&day_type=${generalDayType}`;
				} else {
					url = `/api/daily_distributions?shop_id=${selectedShop}&date=${date}`;
				}
				const res = await fetch(url);
				if (!res.ok) throw new Error('Failed to load distribution rules');
				const data = await res.json();
				setMode(data.mode);
				setDayType(data.day_type);
				setRules(data.rules);
				setEditMode(false);
				setEditingQuantities({});
				setHolidayOverride(false);
			} catch (e) {
				setError(e.message);
			} finally {
				setDataLoading(false);
			}
		};
		fetchRules();
	}, [selectedShop, date, editModeType, generalDayType]);

	// Start editing
	const beginEdit = () => {
		const initial = {};
		rules.forEach(r => { initial[r.lottery_id] = r.quantity; });
		setEditingQuantities(initial);
		setEditMode(true);
		setSuccess(null);
	};

	const cancelEdit = () => {
		if (bulkMode) {
			setBulkMode(false);
			setShowBulkModal(false);
			setBulkFromDate('');
			setBulkDrafts({});
			setBulkSaveStatus({});
		}
		setEditMode(false);
		setEditingQuantities({});
		setHolidayOverride(false);
		setError(null);
	};

	const updateQuantity = (lotteryId, value) => {
		setEditingQuantities(q => {
			const next = { ...q, [lotteryId]: value === '' ? '' : Math.max(0, Number(value)) };
			if (bulkMode) {
				setBulkDrafts(d => ({ ...d, [String(selectedShop)]: next }));
			}
			return next;
		});
	};

	const saveChanges = async () => {
		setSaving(true);
		setError(null);
		setSuccess(null);
		try {
			const ruleArray = Object.entries(editingQuantities).map(([lottery_id, quantity]) => ({ lottery_id: Number(lottery_id), quantity: Number(quantity || 0) }));
			let payload;
			if (editModeType === 'general') {
				// Save general rules (no date)
				payload = {
					shop_id: Number(selectedShop),
					date: null,
					day_type: generalDayType,
					rules: ruleArray
				};
			} else {
				const usedDayType = holidayOverride ? 'HOLIDAY' : computeDayType(date);
				payload = {
					shop_id: Number(selectedShop),
					date,
					day_type: usedDayType,
					rules: ruleArray
				};
			}
			const res = await fetch('/api/daily_distributions', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			if (!res.ok) {
				const errData = await res.json().catch(() => ({ error: 'Save failed' }));
				throw new Error(errData.error || 'Save failed');
			}
			setSuccess('Distribution rules saved');
			// Refetch depending on mode
			let refreshUrl;
			if (editModeType === 'general') {
				refreshUrl = `/api/daily_distributions?shop_id=${selectedShop}&day_type=${generalDayType}`;
			} else {
				refreshUrl = `/api/daily_distributions?shop_id=${selectedShop}&date=${date}`;
			}
			const refresh = await fetch(refreshUrl);
			if (refresh.ok) {
				const data = await refresh.json();
				setMode(data.mode);
				setDayType(data.day_type);
				setRules(data.rules);
			}
			setEditMode(false);
		} catch (e) {
			setError(e.message);
		} finally {
			setSaving(false);
		}
	};

	const openCopyModal = () => {
		setShowCopyModal(true);
		setCopyFromDate('');
		setError(null);
	};

	const closeCopyModal = () => {
		setShowCopyModal(false);
		setCopyFromDate('');
	};

	const copyFromPreviousDate = async () => {
		if (!copyFromDate) {
			setError('Please select a date to copy from');
			return;
		}
		if (!selectedShop) {
			setError('Please select a shop first');
			return;
		}
		setLoadingCopy(true);
		setError(null);
		try {
			const res = await fetch(`/api/daily_distributions?shop_id=${selectedShop}&date=${copyFromDate}`);
			if (!res.ok) throw new Error('Failed to load data from selected date');
			const data = await res.json();
			
			// Populate editing quantities with the copied values
			const copiedQuantities = {};
			data.rules.forEach(r => {
				copiedQuantities[r.lottery_id] = r.quantity;
			});
			setEditingQuantities(copiedQuantities);
			setEditMode(true);
			setShowCopyModal(false);
			setSuccess(`Values copied from ${copyFromDate}. Review and save to apply to ${date}.`);
		} catch (e) {
			setError(e.message);
		} finally {
			setLoadingCopy(false);
		}
	};

	const openBulkModal = () => {
		setShowBulkModal(true);
		setBulkFromDate('');
		setBulkToDate(date);
		setError(null);
		setSuccess(null);
	};

	const closeBulkModal = () => {
		setShowBulkModal(false);
		setBulkFromDate('');
	};

	const fetchRulesForShopAndDate = async (shopId, dateStr) => {
		const res = await fetch(`/api/daily_distributions?shop_id=${shopId}&date=${dateStr}`);
		if (!res.ok) throw new Error('Failed to load distribution rules');
		return res.json();
	};

	const loadBulkShop = async (shopId) => {
		setDataLoading(true);
		setError(null);
		try {
			// Always load rule metadata (name/category) from the source date
			const data = await fetchRulesForShopAndDate(shopId, bulkFromDate);
			setRules(data.rules);
			setMode('bulk');
			setDayType(computeDayType(bulkToDate));

			const shopKey = String(shopId);
			if (bulkDrafts[shopKey]) {
				setEditingQuantities(bulkDrafts[shopKey]);
			} else {
				const copiedQuantities = {};
				data.rules.forEach(r => {
					copiedQuantities[r.lottery_id] = r.quantity;
				});
				setBulkDrafts(d => ({ ...d, [shopKey]: copiedQuantities }));
				setEditingQuantities(copiedQuantities);
			}

			setEditMode(true);
		} catch (e) {
			setError(e.message);
		} finally {
			setDataLoading(false);
		}
	};

	const startBulkCopy = async () => {
		if (!bulkFromDate || !bulkToDate) {
			setError('Please select both From Date and To Date');
			return;
		}
		if (!shops || shops.length === 0) {
			setError('No shops found');
			return;
		}
		setError(null);
		setSuccess(null);
		setShowBulkModal(false);
		setBulkMode(true);
		setEditModeType('date');
		setDate(bulkToDate);
		setBulkIndex(0);
		setBulkDrafts({});
		setBulkSaveStatus({});

		const firstShopId = String(shops[0].id);
		setSelectedShop(firstShopId);
		await loadBulkShop(firstShopId);
	};

	const saveShopDateRules = async (shopId, saveDate, quantitiesObj) => {
		const ruleArray = Object.entries(quantitiesObj).map(([lottery_id, quantity]) => ({
			lottery_id: Number(lottery_id),
			quantity: Number(quantity || 0)
		}));
		const payload = {
			shop_id: Number(shopId),
			date: saveDate,
			day_type: computeDayType(saveDate),
			rules: ruleArray
		};
		const res = await fetch('/api/daily_distributions', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		});
		if (!res.ok) {
			const errData = await res.json().catch(() => ({ error: 'Save failed' }));
			throw new Error(errData.error || 'Save failed');
		}
		return res.json().catch(() => ({}));
	};

	const saveCurrentShopInBackground = (shopId) => {
		const shopKey = String(shopId);
		const quantitiesObj = bulkDrafts[shopKey] || editingQuantities;
		setBulkSaveStatus(s => ({ ...s, [shopKey]: { status: 'saving' } }));
		saveShopDateRules(shopId, bulkToDate, quantitiesObj)
			.then(() => {
				setBulkSaveStatus(s => ({ ...s, [shopKey]: { status: 'saved' } }));
			})
			.catch((e) => {
				setBulkSaveStatus(s => ({ ...s, [shopKey]: { status: 'error', message: e.message } }));
			});
	};

	const goToBulkIndex = async (nextIndex) => {
		if (!shops || shops.length === 0) return;
		const bounded = Math.max(0, Math.min(nextIndex, shops.length - 1));
		setBulkIndex(bounded);
		const nextShopId = String(shops[bounded].id);
		setSelectedShop(nextShopId);
		setDate(bulkToDate);
		await loadBulkShop(nextShopId);
	};

	const saveAndNextShop = async () => {
		if (!shops || shops.length === 0) return;
		setBulkDrafts(d => ({ ...d, [String(selectedShop)]: editingQuantities }));
		saveCurrentShopInBackground(selectedShop);
		await goToBulkIndex(bulkIndex + 1);
	};

	// Derived grouping & totals (use edited values if in editMode)
	const grouped = { NLB: [], DLB: [] };
	rules.forEach(r => {
		if (r.category === 'NLB') grouped.NLB.push(r); else if (r.category === 'DLB') grouped.DLB.push(r);
	});
	// Custom sort orders requested by client
	const NLB_ORDER = ['මහජන සම්පත','ගොවිසෙත','මෙගා පවර්','ධන නිධානය','හදහන','අද සම්පත','ජය','සුභ දවසක්'];
	const DLB_ORDER = ['ලග්න වාසනා','ශනිදා','සුපර්බෝල්','අද කෝටිපති','කප්රුක','සසිරි/ජයෝදා','ජය සම්පත','සුපිරි ධන සම්පත'];
	const NLB_INDEX = new Map(NLB_ORDER.map((n,i)=>[n,i]));
	const DLB_INDEX = new Map(DLB_ORDER.map((n,i)=>[n,i]));
	grouped.NLB.sort((a,b)=>{
		const ia = NLB_INDEX.has(a.name)?NLB_INDEX.get(a.name):1000;
		const ib = NLB_INDEX.has(b.name)?NLB_INDEX.get(b.name):1000;
		if (ia !== ib) return ia - ib;
		return a.name.localeCompare(b.name);
	});
	grouped.DLB.sort((a,b)=>{
		const ia = DLB_INDEX.has(a.name)?DLB_INDEX.get(a.name):1000;
		const ib = DLB_INDEX.has(b.name)?DLB_INDEX.get(b.name):1000;
		if (ia !== ib) return ia - ib;
		return a.name.localeCompare(b.name);
	});
	function displayQuantity(r) {
		return editMode ? Number(editingQuantities[r.lottery_id] ?? 0) : r.quantity;
	}
	const totalNLB = grouped.NLB.reduce((sum, r) => sum + displayQuantity(r), 0);
	const totalDLB = grouped.DLB.reduce((sum, r) => sum + displayQuantity(r), 0);
	const grandTotal = totalNLB + totalDLB;
	const currentBulkShopKey = String(selectedShop || '');
	const bulkStatusList = bulkMode
		? shops.map((shop) => {
			const sid = String(shop.id);
			const st = bulkSaveStatus[sid];
			return {
				sid,
				name: shop.name,
				status: st?.status || 'not-saved',
				message: st?.message || ''
			};
		})
		: [];

	return (
		<div className="min-h-screen bg-[#0f111a]">
			<Header />
			<main className="max-w-7xl mx-auto p-4 sm:p-6">
			<div className="mb-6 rounded-3xl bg-gradient-to-r from-[#181c2b] via-[#23263a] to-[#181c2b] shadow-lg shadow-blue-900/40 border border-blue-900/30 p-6">
				<h1 className="text-2xl sm:text-3xl font-extrabold bg-gradient-to-r from-blue-400 via-cyan-300 to-purple-400 bg-clip-text text-transparent tracking-tight mb-4">Daily Distributions</h1>
				<p className="text-sm text-blue-100/70 mb-4">Configure and override lottery distribution quantities per shop and date. If no date-specific rules exist, general weekday/weekend rules are applied automatically.</p>
				<div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-4">
					<div>
						<label className="block text-xs font-semibold text-blue-200 mb-1">Shop</label>
						<select
							value={selectedShop}
							onChange={e => setSelectedShop(e.target.value)}
							className="w-full rounded-xl bg-[#23263a] border border-blue-800/50 text-blue-100 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
						>
							<option value="" disabled>Select shop</option>
							{shops.map(s => (
								<option key={s.id} value={s.id}>{s.name}</option>
							))}
						</select>
					</div>
					{editModeType === 'date' && (
						<div>
							<label className="block text-xs font-semibold text-blue-200 mb-1">Date</label>
							<input
								type="date"
								value={date}
								onChange={e => setDate(e.target.value)}
								className="w-full rounded-xl bg-[#23263a] border border-blue-800/50 text-blue-100 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
							/>
						</div>
					)}
					{editModeType === 'general' && (
						<div>
							<label className="block text-xs font-semibold text-blue-200 mb-1">General Day Type</label>
							<select
								value={generalDayType}
								onChange={e => setGeneralDayType(e.target.value)}
								className="w-full rounded-xl bg-[#23263a] border border-blue-800/50 text-blue-100 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
							>
								{['WEEKDAY','SATURDAY','SUNDAY','HOLIDAY'].map(t => <option key={t} value={t}>{t}</option>)}
							</select>
						</div>
					)}
					<div>
						<label className="block text-xs font-semibold text-blue-200 mb-1">Mode</label>
						<div className="flex gap-2">
							<button
								onClick={() => setEditModeType('date')}
								className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all ${editModeType==='date' ? 'bg-gradient-to-r from-blue-700 via-blue-500 to-cyan-500 text-white' : 'bg-[#23263a] text-blue-200 border border-blue-800/50'}`}
							>Per Date</button>
							
						</div>
					</div>
					<div className="flex flex-col justify-end">
						{canWrite && !editMode && (
							<div className="flex gap-2">
								<button
									disabled={!selectedShop || dataLoading}
									onClick={beginEdit}
									className="rounded-xl px-4 py-2 bg-gradient-to-r from-blue-700 via-blue-500 to-cyan-500 text-white text-sm font-semibold shadow-lg shadow-blue-900/30 disabled:opacity-40"
								>
									{editModeType === 'general' ? 'Edit General Quantities' : 'Edit Date Quantities'}
								</button>
								{editModeType === 'date' && (
									<button
										disabled={!selectedShop || dataLoading}
										onClick={openCopyModal}
										className="rounded-xl px-4 py-2 bg-gradient-to-r from-purple-700 via-purple-500 to-pink-500 text-white text-sm font-semibold shadow-lg shadow-purple-900/30 disabled:opacity-40"
									>
										Copy from Date
									</button>
								)}
								{editModeType === 'date' && (
									<button
										disabled={dataLoading || shops.length === 0}
										onClick={openBulkModal}
										className="rounded-xl px-4 py-2 bg-gradient-to-r from-emerald-700 via-emerald-500 to-cyan-500 text-white text-sm font-semibold shadow-lg shadow-emerald-900/30 disabled:opacity-40"
									>
										Bulk Copy (All Shops)
									</button>
								)}
							</div>
						)}
						{editMode && (
							<div className="flex gap-2 flex-wrap justify-end">
								{bulkMode ? (
									<>
										<button
											onClick={() => goToBulkIndex(bulkIndex - 1)}
											disabled={bulkIndex === 0 || dataLoading}
											className="rounded-xl px-4 py-2 bg-[#23263a] border border-blue-800/50 text-blue-200 text-sm font-semibold hover:bg-blue-800/50 disabled:opacity-40"
										>
											Prev Shop
										</button>
										<button
											onClick={saveAndNextShop}
											disabled={dataLoading || bulkIndex >= shops.length - 1}
											className="rounded-xl px-4 py-2 bg-gradient-to-r from-cyan-600 via-blue-500 to-purple-600 text-white text-sm font-semibold shadow-lg shadow-blue-900/30 disabled:opacity-40"
										>
											Save & Next Shop
										</button>
										<button
											onClick={async () => { setBulkDrafts(d => ({ ...d, [String(selectedShop)]: editingQuantities })); await goToBulkIndex(bulkIndex + 1); }}
											disabled={dataLoading || bulkIndex >= shops.length - 1}
											className="rounded-xl px-4 py-2 bg-[#23263a] border border-blue-800/50 text-blue-200 text-sm font-semibold hover:bg-blue-800/50 disabled:opacity-40"
										>
											Next (No Save)
										</button>
										<button
											onClick={() => { setBulkDrafts(d => ({ ...d, [String(selectedShop)]: editingQuantities })); saveCurrentShopInBackground(selectedShop); }}
											disabled={dataLoading}
											className="rounded-xl px-4 py-2 bg-gradient-to-r from-emerald-600 via-emerald-500 to-cyan-500 text-white text-sm font-semibold shadow-lg shadow-emerald-900/30 disabled:opacity-40"
										>
											Save This Shop
										</button>
										<button
											onClick={cancelEdit}
											className="rounded-xl px-4 py-2 bg-[#23263a] border border-blue-800/50 text-blue-200 text-sm font-semibold hover:bg-blue-800/50"
										>
											Exit Bulk
										</button>
									</>
								) : (
									<>
										<button
											onClick={saveChanges}
											disabled={saving}
											className="rounded-xl px-4 py-2 bg-gradient-to-r from-cyan-600 via-blue-500 to-purple-600 text-white text-sm font-semibold shadow-lg shadow-blue-900/30 disabled:opacity-40"
										>{saving ? 'Saving...' : 'Save'}</button>
										<button
											onClick={cancelEdit}
											disabled={saving}
											className="rounded-xl px-4 py-2 bg-[#23263a] border border-blue-800/50 text-blue-200 text-sm font-semibold hover:bg-blue-800/50"
										>Cancel</button>
									</>
								)}
							</div>
						)}
					</div>
				</div>
				{bulkMode && shops.length > 0 && (
					<div className="mb-4 rounded-2xl bg-[#141827] border border-blue-800/40 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
						<div className="text-xs text-blue-200">
							<span className="font-semibold text-cyan-300">Bulk Copy Mode</span>
							<span className="mx-2 text-blue-400">•</span>
							From <span className="font-semibold">{bulkFromDate}</span> to <span className="font-semibold">{bulkToDate}</span>
							<span className="mx-2 text-blue-400">•</span>
							Shop {bulkIndex + 1} of {shops.length}: <span className="font-semibold">{shops[bulkIndex]?.name}</span>
						</div>
						<div className="text-[11px] text-blue-300 flex flex-wrap gap-2">
							{bulkStatusList.map((st) => (
								<span
									key={st.sid}
									title={st.message}
									className={`px-2 py-1 rounded-lg border ${st.status === 'saved'
										? 'bg-green-900/30 border-green-700/50 text-green-200'
										: st.status === 'saving'
											? 'bg-blue-900/30 border-blue-700/50 text-blue-200'
											: st.status === 'error'
												? 'bg-red-900/30 border-red-700/50 text-red-200'
												: 'bg-[#181c2b] border-blue-800/40 text-blue-200'
									}${st.sid === currentBulkShopKey ? ' ring-1 ring-cyan-400/60' : ''}`}
								>
									{st.name}: {st.status}
								</span>
							))}
						</div>
					</div>
				)}
				{/* {editMode && editModeType === 'date' && (
					<label className="inline-flex items-center space-x-2 text-xs font-semibold text-blue-100 mb-4">
						<input
							type="checkbox"
							checked={holidayOverride}
							onChange={e => setHolidayOverride(e.target.checked)}
							className="rounded text-cyan-500 focus:ring-cyan-400"
						/>
						<span>Mark this date as HOLIDAY (override day type)</span>
					</label>
				)} */}
				<div className="text-xs text-blue-300 mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
					{/* <span>Effective mode: <span className="font-bold">{mode === 'date-specific' ? 'DATE-SPECIFIC OVERRIDE' : (mode==='general-edit' ? 'GENERAL RULES EDIT' : 'GENERAL RULES')} ({holidayOverride ? 'HOLIDAY' : dayType})</span></span> */}
					<div className="flex flex-wrap gap-3 text-[11px]">
						<span className="px-2 py-1 rounded-lg bg-[#181c2b] border border-blue-800/40 text-blue-200">NLB Total: <span className="font-semibold text-cyan-300">{totalNLB}</span></span>
						<span className="px-2 py-1 rounded-lg bg-[#181c2b] border border-blue-800/40 text-blue-200">DLB Total: <span className="font-semibold text-cyan-300">{totalDLB}</span></span>
						<span className="px-2 py-1 rounded-lg bg-[#181c2b] border border-blue-800/40 text-blue-200">Grand Total: <span className="font-semibold text-cyan-300">{grandTotal}</span></span>
					</div>
				</div>
				{error && <div className="mb-3 rounded-xl bg-red-900/40 border border-red-700/50 text-red-200 px-4 py-2 text-sm">{error}</div>}
				{success && <div className="mb-3 rounded-xl bg-green-900/40 border border-green-700/50 text-green-200 px-4 py-2 text-sm">{success}</div>}
				<div className="rounded-2xl bg-[#23263a] border border-blue-900/40 p-4">
					{dataLoading ? (
						<div className="text-blue-200 text-sm">Loading rules...</div>
					) : (
						<div>
							{/* Desktop grouped table */}
							<div className="hidden md:block">
								<table className="w-full text-sm">
									<thead>
										<tr className="text-blue-200 border-b border-blue-800/50">
											<th className="py-2 text-left font-semibold w-1/2">Lottery</th>
											<th className="py-2 text-left font-semibold w-1/4">Category</th>
											<th className="py-2 text-left font-semibold w-1/4">Quantity</th>
										</tr>
									</thead>
									<tbody>
										{/* NLB Section */}
										
										{grouped.NLB.map(r => (
											<tr key={r.lottery_id} className="border-b border-blue-800/30 last:border-none">
												<td className="py-2 text-blue-100 font-medium">{r.name}</td>
												<td className="py-2 text-blue-300">{r.category}</td>
												<td className="py-2">
													{editMode ? (
														<input
															type="number"
															min={0}
															value={editingQuantities[r.lottery_id] ?? 0}
															onChange={e => updateQuantity(r.lottery_id, e.target.value)}
															onWheel={e => e.currentTarget.blur()}
															className="w-24 rounded-lg bg-[#181c2b] border border-blue-800/50 text-blue-100 p-1 px-2 focus:outline-none focus:ring-2 focus:ring-cyan-400"
														/>
													) : (
														<span className="text-blue-100">{displayQuantity(r)}</span>
													)}
												</td>
											</tr>
										))}
										<tr className="bg-[#141827]">
											<td colSpan={3} className="py-2 px-2 text-cyan-300 font-semibold tracking-wide">NLB Lotteries (Total: {totalNLB})</td>
										</tr>
										<br></br>
										{/* DLB Section */}
										
										{grouped.DLB.map(r => (
											<tr key={r.lottery_id} className="border-b border-blue-800/30 last:border-none">
												<td className="py-2 text-blue-100 font-medium">{r.name}</td>
												<td className="py-2 text-blue-300">{r.category}</td>
												<td className="py-2">
													{editMode ? (
														<input
															type="number"
															min={0}
															value={editingQuantities[r.lottery_id] ?? 0}
															onChange={e => updateQuantity(r.lottery_id, e.target.value)}
															onWheel={e => e.currentTarget.blur()}
															className="w-24 rounded-lg bg-[#181c2b] border border-blue-800/50 text-blue-100 p-1 px-2 focus:outline-none focus:ring-2 focus:ring-cyan-400"
														/>
													) : (
														<span className="text-blue-100">{displayQuantity(r)}</span>
													)}
												</td>
											</tr>
										))}
										<tr className="bg-[#141827]">
											<td colSpan={3} className="py-2 px-2 text-cyan-300 font-semibold tracking-wide">DLB Lotteries (Total: {totalDLB})</td>
										</tr>
										<br></br>
										{/* Grand total row */}
										<tr className="bg-[#181c2b]">
											<td colSpan={2} className="py-2 px-2 text-blue-200 font-semibold">Grand Total</td>
											<td className="py-2 px-2 text-cyan-300 font-bold">{grandTotal}</td>
										</tr>
									</tbody>
								</table>
							</div>
							{/* Mobile grouped cards */}
							<div className="md:hidden space-y-5">
								<div>
									<div className="text-cyan-300 text-xs font-semibold mb-2">NLB Lotteries (Total: {totalNLB})</div>
									<div className="space-y-3">
										{grouped.NLB.map(r => (
											<div key={r.lottery_id} className="rounded-xl bg-[#181c2b] border border-blue-800/40 p-3 flex justify-between items-center">
												<div>
													<div className="text-blue-100 font-semibold text-sm">{r.name}</div>
													<div className="text-[11px] text-blue-300">Category: {r.category}</div>
												</div>
												<div>
													{editMode ? (
														<input
															type="number"
															min={0}
															value={editingQuantities[r.lottery_id] ?? 0}
															onChange={e => updateQuantity(r.lottery_id, e.target.value)}
															onWheel={e => e.currentTarget.blur()}
															className="w-20 rounded-lg bg-[#23263a] border border-blue-800/50 text-blue-100 p-1 px-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
														/>
													) : (
														<span className="text-blue-100 font-semibold">{displayQuantity(r)}</span>
													)}
												</div>
											</div>
										))}
									</div>
								</div>
								<div>
									<div className="text-cyan-300 text-xs font-semibold mb-2">DLB Lotteries (Total: {totalDLB})</div>
									<div className="space-y-3">
										{grouped.DLB.map(r => (
											<div key={r.lottery_id} className="rounded-xl bg-[#181c2b] border border-blue-800/40 p-3 flex justify-between items-center">
												<div>
													<div className="text-blue-100 font-semibold text-sm">{r.name}</div>
													<div className="text-[11px] text-blue-300">Category: {r.category}</div>
												</div>
												<div>
													{editMode ? (
														<input
															type="number"
															min={0}
															value={editingQuantities[r.lottery_id] ?? 0}
															onChange={e => updateQuantity(r.lottery_id, e.target.value)}
															onWheel={e => e.currentTarget.blur()}
															className="w-20 rounded-lg bg-[#23263a] border border-blue-800/50 text-blue-100 p-1 px-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
														/>
													) : (
														<span className="text-blue-100 font-semibold">{displayQuantity(r)}</span>
													)}
												</div>
											</div>
										))}
									</div>
								</div>
								<div className="rounded-xl bg-[#141827] border border-blue-800/40 p-3 flex justify-between items-center">
									<div className="text-blue-200 text-xs font-semibold">Grand Total</div>
									<div className="text-cyan-300 font-bold">{grandTotal}</div>
								</div>
							</div>
						</div>
					)}
				</div>
			</div>

			{/* Bulk Copy Modal */}
			{canWrite && showBulkModal && (
				<div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
					<div className="bg-[#181c2b] rounded-2xl border border-blue-800/50 shadow-2xl max-w-lg w-full p-6">
						<h2 className="text-xl font-bold bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent mb-4">Bulk Copy (All Shops)</h2>
						<p className="text-sm text-blue-200 mb-4">
							Pick a source date (copy from) and target date (save to). You can review/edit each shop, and saves will run in the background while you move to the next shop.
						</p>
						<div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
							<div>
								<label className="block text-xs font-semibold text-blue-200 mb-2">From Date</label>
								<input
									type="date"
									value={bulkFromDate}
									onChange={e => setBulkFromDate(e.target.value)}
									className="w-full rounded-xl bg-[#23263a] border border-blue-800/50 text-blue-100 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
								/>
							</div>
							<div>
								<label className="block text-xs font-semibold text-blue-200 mb-2">To Date</label>
								<input
									type="date"
									value={bulkToDate}
									onChange={e => setBulkToDate(e.target.value)}
									className="w-full rounded-xl bg-[#23263a] border border-blue-800/50 text-blue-100 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
								/>
							</div>
						</div>
						<div className="text-[11px] text-blue-300 mb-4">
							Nothing is saved until you use “Save This Shop” or “Save & Next Shop”.
						</div>
						{error && <div className="mb-3 rounded-xl bg-red-900/40 border border-red-700/50 text-red-200 px-4 py-2 text-sm">{error}</div>}
						<div className="flex gap-3 justify-end">
							<button
								onClick={closeBulkModal}
								className="rounded-xl px-4 py-2 bg-[#23263a] border border-blue-800/50 text-blue-200 text-sm font-semibold hover:bg-blue-800/50"
							>
								Cancel
							</button>
							<button
								onClick={startBulkCopy}
								disabled={!bulkFromDate || !bulkToDate || shops.length === 0}
								className="rounded-xl px-4 py-2 bg-gradient-to-r from-emerald-600 via-emerald-500 to-cyan-500 text-white text-sm font-semibold shadow-lg shadow-emerald-900/30 disabled:opacity-40"
							>
								Start Bulk Copy
							</button>
						</div>
					</div>
				</div>
			)}

			{/* Copy from Previous Date Modal */}
			{canWrite && showCopyModal && (
				<div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
					<div className="bg-[#181c2b] rounded-2xl border border-blue-800/50 shadow-2xl max-w-md w-full p-6">
						<h2 className="text-xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent mb-4">Copy from Previous Date</h2>
						<p className="text-sm text-blue-200 mb-4">
							Select a previous date to copy distribution values from. The values will be loaded into edit mode for the current date ({date}).
						</p>
						<div className="mb-4">
							<label className="block text-xs font-semibold text-blue-200 mb-2">Select Date to Copy From</label>
							<input
								type="date"
								value={copyFromDate}
								onChange={e => setCopyFromDate(e.target.value)}
								
								className="w-full rounded-xl bg-[#23263a] border border-blue-800/50 text-blue-100 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
							/>
						</div>
						{error && <div className="mb-3 rounded-xl bg-red-900/40 border border-red-700/50 text-red-200 px-4 py-2 text-sm">{error}</div>}
						<div className="flex gap-3 justify-end">
							<button
								onClick={closeCopyModal}
								disabled={loadingCopy}
								className="rounded-xl px-4 py-2 bg-[#23263a] border border-blue-800/50 text-blue-200 text-sm font-semibold hover:bg-blue-800/50 disabled:opacity-40"
							>
								Cancel
							</button>
							<button
								onClick={copyFromPreviousDate}
								disabled={loadingCopy || !copyFromDate}
								className="rounded-xl px-4 py-2 bg-gradient-to-r from-purple-600 via-purple-500 to-pink-500 text-white text-sm font-semibold shadow-lg shadow-purple-900/30 disabled:opacity-40"
							>
								{loadingCopy ? 'Loading...' : 'Load Values'}
							</button>
						</div>
					</div>
				</div>
			)}
			</main>
		</div>
	);
}

