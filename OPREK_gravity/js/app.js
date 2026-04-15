        import { initializeApp } from "firebase/app";
        import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut, createUserWithEmailAndPassword } from "firebase/auth";
        import { getFirestore, collection, getDocs, doc, setDoc, getDoc, updateDoc, addDoc, query, where, deleteDoc, orderBy, writeBatch, limit, serverTimestamp, enableIndexedDbPersistence } from "firebase/firestore";
        import { getStorage, ref, uploadBytes, getDownloadURL, uploadBytesResumable } from "firebase/storage";

        // Firebase Config
        const firebaseConfig = {
            apiKey: "AIzaSyBb4OC5Ln4WNhj1-BH9QLrAs-aUpDkMBP4",
            authDomain: "app-puskesmas.firebaseapp.com",
            projectId: "app-puskesmas",
            storageBucket: "app-puskesmas.firebasestorage.app",
            messagingSenderId: "988523562003",
            appId: "1:988523562003:web:7b4212dc7590a46a35abe6",
            measurementId: "G-TBBP610HEY"
        };

        const app = initializeApp(firebaseConfig);
        const auth = getAuth(app);
        const db = getFirestore(app);

        // Enable Offline Persistence
        enableIndexedDbPersistence(db).catch((err) => {
            if (err.code === 'failed-precondition') {
                console.warn("[Offline] Multiple tabs open, persistence disabled.");
            } else if (err.code === 'unimplemented') {
                console.warn("[Offline] Browser not supported.");
            }
        });

        // ===== [PHASE 3] GLOBAL UTILITIES =====

        // 1. Debounced Lucide Icon Refresh — consolidates 36+ calls into batched renders
        let _lucideTimer = null;
        window.refreshIcons = () => {
            clearTimeout(_lucideTimer);
            _lucideTimer = setTimeout(() => {
                if (window.lucide) window.lucide.createIcons();
            }, 100);
        };

        // 2. Client-side Firestore Cache — avoids re-reading unchanged data
        const _fsCache = {};
        window.cachedGetDocs = async (collRef, cacheKey, ttlMs = 30000) => {
            const now = Date.now();
            if (_fsCache[cacheKey] && (now - _fsCache[cacheKey].ts) < ttlMs) {
                console.log(`[Cache] HIT: ${cacheKey}`);
                return _fsCache[cacheKey].data;
            }
            const snap = await getDocs(collRef);
            _fsCache[cacheKey] = { data: snap, ts: now };
            console.log(`[Cache] MISS: ${cacheKey} (${snap.size} docs)`);
            return snap;
        };
        window.invalidateCache = (key) => { 
            if (key) delete _fsCache[key]; 
            else Object.keys(_fsCache).forEach(k => delete _fsCache[k]); 
        };

        // 3. Custom Modal System — replaces native alert/confirm/prompt
        window.showModal = (message, type = 'info') => {
            return new Promise((resolve) => {
                const overlay = document.createElement('div');
                overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm';
                overlay.style.animation = 'fadeIn 0.2s ease-out';
                overlay.setAttribute('role', 'alertdialog');
                overlay.setAttribute('aria-modal', 'true');
                overlay.setAttribute('aria-labelledby', '_modal-title');
                
                const colors = {
                    info: { bg: 'bg-blue-50', border: 'border-blue-200', icon: '💬', btn: 'bg-blue-600 hover:bg-blue-700' },
                    success: { bg: 'bg-emerald-50', border: 'border-emerald-200', icon: '✅', btn: 'bg-emerald-600 hover:bg-emerald-700' },
                    warning: { bg: 'bg-amber-50', border: 'border-amber-200', icon: '⚠️', btn: 'bg-amber-600 hover:bg-amber-700' },
                    error: { bg: 'bg-rose-50', border: 'border-rose-200', icon: '❌', btn: 'bg-rose-600 hover:bg-rose-700' }
                };
                const c = colors[type] || colors.info;
                
                overlay.innerHTML = `
                    <div class="${c.bg} ${c.border} border-2 rounded-2xl shadow-2xl max-w-sm w-full mx-4 p-6">
                        <div class="text-center">
                            <div class="text-3xl mb-3" aria-hidden="true">${c.icon}</div>
                            <p id="_modal-title" class="text-[13px] font-bold text-slate-800 leading-relaxed mb-5">${window.sanitizeHTML(message)}</p>
                            <button id="_modal-ok" class="${c.btn} text-white font-black text-[11px] uppercase tracking-widest px-6 py-2.5 rounded-xl transition-all">OK</button>
                        </div>
                    </div>
                `;
                document.body.appendChild(overlay);
                
                // Auto Focus for Screen Reader
                setTimeout(() => overlay.querySelector('#_modal-ok').focus(), 100);
                
                const closeModal = () => { overlay.remove(); resolve(true); };
                overlay.querySelector('#_modal-ok').addEventListener('click', closeModal);
                overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
            });
        };

        window.showConfirm = (message) => {
            return new Promise((resolve) => {
                const overlay = document.createElement('div');
                overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm';
                overlay.style.animation = 'fadeIn 0.2s ease-out';
                overlay.setAttribute('role', 'alertdialog');
                overlay.setAttribute('aria-modal', 'true');
                overlay.setAttribute('aria-labelledby', '_modal-title');
                
                overlay.innerHTML = `
                    <div class="bg-white border-2 border-amber-200 rounded-2xl shadow-2xl max-w-sm w-full mx-4 p-6">
                        <div class="text-center">
                            <div class="text-3xl mb-3" aria-hidden="true">⚠️</div>
                            <p id="_modal-title" class="text-[13px] font-bold text-slate-800 leading-relaxed mb-5">${window.sanitizeHTML(message)}</p>
                            <div class="flex gap-3 justify-center">
                                <button id="_modal-cancel" class="bg-slate-200 hover:bg-slate-300 text-slate-700 font-black text-[11px] uppercase tracking-widest px-5 py-2.5 rounded-xl transition-all">Batal</button>
                                <button id="_modal-yes" class="bg-rose-600 hover:bg-rose-700 text-white font-black text-[11px] uppercase tracking-widest px-5 py-2.5 rounded-xl transition-all">Ya, Lanjutkan</button>
                            </div>
                        </div>
                    </div>
                `;
                document.body.appendChild(overlay);
                
                // Keep focus inside dialog
                setTimeout(() => overlay.querySelector('#_modal-yes').focus(), 100);
                
                overlay.querySelector('#_modal-yes').addEventListener('click', () => { overlay.remove(); resolve(true); });
                overlay.querySelector('#_modal-cancel').addEventListener('click', () => { overlay.remove(); resolve(false); });
            });
        };

        window.showPrompt = (message) => {
            return new Promise((resolve) => {
                const overlay = document.createElement('div');
                overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm px-4';
                overlay.style.animation = 'fadeIn 0.2s ease-out';
                overlay.setAttribute('role', 'dialog');
                overlay.setAttribute('aria-modal', 'true');
                overlay.setAttribute('aria-labelledby', '_modal-title');
                
                overlay.innerHTML = `
                    <div class="bg-white border-2 border-blue-200 rounded-2xl shadow-2xl max-w-sm w-full mx-auto p-6">
                        <div class="text-center">
                            <div class="text-3xl mb-3" aria-hidden="true">✍️</div>
                            <p id="_modal-title" class="text-[13px] font-bold text-slate-800 leading-relaxed mb-4">${window.sanitizeHTML(message)}</p>
                            <input type="text" id="_modal-input" aria-labelledby="_modal-title" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-5 font-bold" autocomplete="off">
                            <div class="flex gap-3 justify-center">
                                <button id="_modal-cancel" class="bg-slate-200 hover:bg-slate-300 text-slate-700 font-black text-[11px] uppercase tracking-widest px-5 py-2.5 rounded-xl transition-all">Batal</button>
                                <button id="_modal-yes" class="bg-blue-600 hover:bg-blue-700 text-white font-black text-[11px] uppercase tracking-widest px-5 py-2.5 rounded-xl transition-all">Simpan</button>
                            </div>
                        </div>
                    </div>
                `;
                document.body.appendChild(overlay);
                setTimeout(() => overlay.querySelector('#_modal-input').focus(), 100);
                
                overlay.querySelector('#_modal-yes').addEventListener('click', () => { overlay.remove(); resolve(overlay.querySelector('#_modal-input').value); });
                overlay.querySelector('#_modal-cancel').addEventListener('click', () => { overlay.remove(); resolve(null); });
                overlay.querySelector('#_modal-input').addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') { overlay.remove(); resolve(e.target.value); }
                    if (e.key === 'Escape') { overlay.remove(); resolve(null); }
                });
            });
        };

        // 4. Override Native Alert System Globally
        window.originalAlert = window.alert;
        window.alert = (msg) => { window.showModal(msg, 'info'); };


        // --- GLOBAL HELPERS & SECURITY ---
        window.sanitizeHTML = (str) => {
            if (str === null || str === undefined) return '';
            const testDiv = document.createElement('div');
            testDiv.textContent = str;
            return testDiv.innerHTML;
        };

        // Disable sensitive console logs in production (Prevents leaking Emails/Auth Tokens)
        if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
            console.log = function() {};
            console.warn = function() {};
        }

        // 30-Minute Inactivity Auto-Logout
        let inactivityTimeout;
        const resetInactivity = () => {
            clearTimeout(inactivityTimeout);
            // 30 minutes = 1800000 ms
            inactivityTimeout = setTimeout(() => {
                if (localStorage.length > 0 && typeof logout === 'function') {
                    window.originalAlert("Sesi Anda telah berakhir karena tidak ada aktivitas selama 30 menit. Silakan login kembali demi keamanan data.");
                    logout();
                }
            }, 1800000);
        };
        ['mousemove', 'keydown', 'mousedown', 'touchstart'].forEach(e => document.addEventListener(e, resetInactivity, {passive: true}));
        resetInactivity();

        window.toTitleCase = (str) => {
            if (!str || typeof str !== 'string') return str || "";
            }).join(' ');
        };

        // Cloudinary Image Optimizer (Adaptive resizing for Low-RAM devices)
        window.optimizeCloudinaryUrl = (url, width = 400) => {
            if (!url || typeof url !== 'string' || !url.includes('cloudinary.com')) return url;
            // Inject transformation if not already there
            if (url.includes('/upload/') && !url.includes('/w_')) {
                return url.replace('/upload/', `/upload/w_${width},c_limit,f_auto,q_auto/`);
            }
            return url;
        };

        window.formatDateID = (dateStr) => {
            if (!dateStr || dateStr === "-" || typeof dateStr !== 'string') return dateStr || "-";
            const parts = dateStr.split('-');
            if (parts.length === 3 && parts[0].length === 4) {
                return `${parts[2]}/${parts[1]}/${parts[0]}`;
            }
            return dateStr;
        };

        window.sanitize = (str) => {
            if (!str || typeof str !== 'string') return str;
            return str.replace(/[&<>"']/g, (m) => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[m]);
        };

        window.hasDataInGroup = (fields, data) => {
            if (!fields || !data) return false;
            return fields.some(f => {
                const val = data[f.id];
                if (val === undefined || val === null) return false;
                const s = String(val).trim();
                // Harden: Ignore empty strings, "null" string, and common placeholders
                return s !== '' && s !== '-' && s !== '.' && s !== '0' && s.toLowerCase() !== 'null';
            });
        };

        window.adminViewUnitEtalase = (id) => {
            currentUnitId = id;
            localStorage.setItem('public_target_unit', id);
            window.switchView('user');
        };

        window.repairAllVisibility = async () => {
            const btn = event.currentTarget;
            const orig = btn.innerHTML;
            btn.innerHTML = 'MEMPROSES...';
            btn.disabled = true;

            try {
                // 1. Group custom fields by their parent group
                const fSnap = await cachedGetDocs(collection(db, "customFields"), "customFields");
                const groupToFields = {
                    "GEDUNG KEDUA": [],
                    "GEDUNG KETIGA": [],
                    "GEDUNG KEEMPAT": []
                };
                fSnap.forEach(d => {
                    const g = (d.data().targetGroup || "").trim().toUpperCase();
                    if (groupToFields[g]) groupToFields[g].push(d.id);
                });

                // Diagnostics for the Admin
                console.log("Repair Visibility Diagnostics:", {
                    g2_fields: groupToFields["GEDUNG KEDUA"].length,
                    g3_fields: groupToFields["GEDUNG KETIGA"].length,
                    g4_fields: groupToFields["GEDUNG KEEMPAT"].length
                });

                const uSnap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                let count = 0;
                
                for (const uDoc of uSnap.docs) {
                    const u = uDoc.data();
                    const repair = {};
                    
                    // Helper to check if any field in a list has data (NUCLEAR HARDENED)
                    const hasDataInList = (fieldIds) => {
                        if (!fieldIds || fieldIds.length === 0) return false;
                        return fieldIds.some(fid => {
                            const val = u[fid];
                            if (val === undefined || val === null) return false;
                            const s = String(val).trim().toLowerCase();
                            // Nuclear placeholders: empty, dash, dot, zero, null, excel errors
                            const isPlaceholder = (
                                s === '' || s === '-' || s === '.' || s === '0' || 
                                s === 'null' || s === 'undefined' || s === '#n/a' || 
                                s === 'n/a' || s === 'nan' || s === '[null]'
                            );
                            return !isPlaceholder;
                        });
                    };

                    // Check bidirectional cleanup
                    const hasG2 = hasDataInList(groupToFields["GEDUNG KEDUA"]);
                    const hasG3 = hasDataInList(groupToFields["GEDUNG KETIGA"]);
                    const hasG4 = hasDataInList(groupToFields["GEDUNG KEEMPAT"]);

                    // FORCE NORMALIZATION: Compare against strictly normalized booleans
                    const currentG2 = (u.has_gedung2 === true || u.has_gedung2 === 'true');
                    const currentG3 = (u.has_gedung3 === true || u.has_gedung3 === 'true');
                    const currentG4 = (u.has_gedung4 === true || u.has_gedung4 === 'true');

                    if (hasG2 !== currentG2) repair.has_gedung2 = hasG2;
                    if (hasG3 !== currentG3) repair.has_gedung3 = hasG3;
                    if (hasG4 !== currentG4) repair.has_gedung4 = hasG4;

                    if (Object.keys(repair).length > 0) {
                        window.invalidateCache(); await updateDoc(doc(db, "pkm_units", uDoc.id), { ...repair, updated_at: new Date() });
                        count++;
                    }
                }
                alert(`METODE NUKLIR SELESAI!\n\nBerhasil mensinkronkan ${count} unit.\nSemua gedung kosong (termasuk isi strip/titik/#N/A) telah disembunyikan.`);
                if (count > 0) loadAdminData();
            } catch (e) {
                alert("Error Nuklir: " + e.message);
            } finally {
                btn.innerHTML = orig;
                btn.disabled = false;
            }
        };

        window.cleanPkmName = (s) => {
            return String(s || "").toUpperCase()
                .replace(/^(PUSKESMAS|PKM|Puskesmas|Pkm)\s+/i, '') // Hapus prefix
                .replace(/\s+/g, '') // Hapus semua spasi
                .trim();
        };
        const storage = getStorage(app);

        let currentRole = null;
        let currentUnitId = null;
        let allUnits = [];
        let selectedType = 'PUSKESMAS';

        // NAVIGATION
        window.switchView = (id) => {
            const currentId = localStorage.getItem('active_view');
            if (currentId && currentId !== id) {
                window.prevView = currentId;
            }
            console.log("[Router] Switching to:", id);
                        localStorage.setItem('active_view', id); // SAVE STATE FOR REFRESH PERSISTENCE
            const allViews = document.querySelectorAll('.view');
            allViews.forEach(v => {
                v.classList.remove('active');
                v.style.display = 'none';
            });

            const target = document.getElementById('view-' + id);
            if (target) {
                target.classList.add('active');
                target.style.display = 'block';
                
                // Trigger view-specific loads
                if (id === 'admin') loadAdminData();
                else if (id === 'subadmin') loadSubAdminData();
                else if (id === 'sarpras') window.loadSarprasDashboard();
                else if (id === 'user') loadPublicDashboard();
                else if (id === 'laporan-pengawas') window.initLaporanPengawas();
                else if (id === 'monitoring-pengawas') window.loadMonitoringPengawas();
                
                console.log("[Router] Target view activated:", id);
            } else {
                console.error("[Router] FATAL: View ID not found: view-" + id);
                return;
            }

            if (id === 'public' || id === 'portal') {
                try { 
                    window.loadPortalState();
                    window.initDraggableDashboard(); 
                } catch(e) { console.error("Portal Init Error:", e); }
            }
            if (id === 'download-laporan') {
                window.initDownloadData();
            }

            window.goBack = () => {
                if (window.prevView) window.switchView(window.prevView);
                else window.switchView('public');
            };

            // Update top-nav buttons based on view
            const btnEnter = document.getElementById('btn-enter-panel');
            const btnBack = document.getElementById('btn-back-home');

            const btnShowEtalase = document.getElementById('btn-show-etalase');
            const adminSwitcher = document.getElementById('admin-etalase-switcher');

            if (adminSwitcher) adminSwitcher.classList.add('hidden');

            if (id === 'public') {
                if (currentRole || localStorage.getItem('sub_admin_unit')) {
                    if (btnEnter) btnEnter.classList.remove('hidden');
                    if (btnBack) btnBack.classList.add('hidden');
                    if (btnShowEtalase) btnShowEtalase.classList.add('hidden');
                }
                try { initDashboardChart(); } catch (e) { console.error('[Chart]', e); }
                updateGlobalStats().catch(e => console.error('[Stats]', e));
            } else {
                if (btnEnter) btnEnter.classList.add('hidden');
                if (btnBack) btnBack.classList.remove('hidden');

                // Show Etalase button ONLY for Sub-Admin view
                if (id === 'subadmin') {
                    if (btnShowEtalase) btnShowEtalase.classList.remove('hidden');
                } else {
                    if (btnShowEtalase) btnShowEtalase.classList.add('hidden');
                }
            }

            if (id === 'admin') {
                try {
                    const savedAdminSec = localStorage.getItem('active_admin_section') || 'units';
                    window.showAdminSection(savedAdminSec);
                } catch (e) { console.error('[Admin]', e); }
            }
            if (id === 'subadmin') {
                loadSubAdminData().then(() => {
                    const savedSubSec = localStorage.getItem('active_subadmin_section') || 'profil';
                    window.showSubSection(savedSubSec);
                }).catch(e => console.error('[SubAdmin]', e));
            }
            if (id === 'portal') {
                window.loadPortalState && window.loadPortalState();
            }
            if (id === 'user') {
                loadPublicDashboard().catch(e => console.error('[Public]', e));
            }
            if (id === 'query-data') {
                window.initQueryModule && window.initQueryModule();
            }
            if (id === 'laporan-pengawas') {
                window.initLaporanPengawas();
            }

            window.scroll(0, 0);
            window.refreshIcons();
        };

        // --- SUPERVISOR REPORT LOGIC ---
        window.initLaporanPengawas = async () => {
            const now = new Date();
            const dateInput = document.getElementById('p-tgl');
            const timeInput = document.getElementById('p-jam');
            if (dateInput) dateInput.value = now.toISOString().split('T')[0];
            if (timeInput) timeInput.value = now.toTimeString().slice(0,5);

            // Pre-fill Name if available from session
            const savedName = localStorage.getItem('pengawas_name');
            const nameInp = document.getElementById('p-nama');
            if (savedName && nameInp) nameInp.value = savedName;

            // Render Dynamic Fields
            const extraContainer = document.getElementById('p-extra-fields');
            if (extraContainer) {
                extraContainer.innerHTML = '<div class="col-span-full py-4 text-center text-indigo-400 font-bold animate-pulse text-[10px]">MEMUAT FORMULIR TAMBAHAN...</div>';
                try {
                    const snap = await getDocs(query(collection(db, "customFields"), where("targetGroup", "==", "LAPORAN PENGAWAS")));
                    extraContainer.innerHTML = '';
                    let fields = [];
                    snap.forEach(d => fields.push({ id: d.id, ...d.data() }));
                    fields.sort((a, b) => (a.order || 0) - (b.order || 0));

                    if (fields.length > 0) {
                        fields.forEach(f => {
                            const wrap = createFieldInput(f, f.id, '', 'pengawas-dynamic-input');
                            // Style adjustments for pengawas form
                            wrap.querySelectorAll('input, select, textarea').forEach(el => {
                                el.classList.remove('focus:ring-emerald-500', 'border-slate-200');
                                el.classList.add('focus:ring-indigo-500', 'border-indigo-100', 'bg-white/50');
                                el.style.padding = '1rem';
                                el.style.borderRadius = '1.25rem';
                                if (el.tagName !== 'SELECT') el.style.height = 'auto';
                            });
                            extraContainer.appendChild(wrap);
                        });
                        window.refreshIcons();
                    }
                } catch (e) {
                    console.error("Gagal memuat field tambahan:", e);
                    extraContainer.innerHTML = '';
                }
            }

            // Get GPS
            if (navigator.geolocation) {
                const coordInp = document.getElementById('p-coords');
                navigator.geolocation.getCurrentPosition((pos) => {
                    if (coordInp) coordInp.value = `${pos.coords.latitude}, ${pos.coords.longitude}`;
                }, (err) => {
                    if (coordInp) coordInp.value = "GPS Dimatikan/Error: " + err.message;
                }, { enableHighAccuracy: true });
            }
        };

        window.previewImage = (input, previewId) => {
            const preview = document.getElementById(previewId);
            const placeholder = preview.nextElementSibling;
            if (input.files && input.files[0]) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    preview.src = e.target.result;
                    preview.classList.remove('hidden');
                    if (placeholder && placeholder.id.includes('placeholder')) placeholder.classList.add('hidden');
                };
                reader.readAsDataURL(input.files[0]);
            }
        };

        window.toggleWeeklyFields = (isVisible) => {
            const target = document.getElementById('weekly-fields');
            if (target) {
                target.classList.toggle('hidden', !isVisible);
                // Make required if visible
                document.getElementById('p-target-pct').required = isVisible;
                document.getElementById('p-capaian-pct').required = isVisible;
            }
        };

        window.calcProjectEndDate = () => {
            const startStr = document.getElementById('p-acc-tgl-awal').value;
            const duration = parseInt(document.getElementById('p-acc-durasi').value) || 0;
            const endInp = document.getElementById('p-acc-tgl-akhir');

            if (startStr && duration > 0 && endInp) {
                const startDate = new Date(startStr);
                // Construction duration usually includes the start date, so we add (duration - 1) days
                const endDate = new Date(startDate);
                endDate.setDate(startDate.getDate() + duration - 1);
                
                const yyyy = endDate.getFullYear();
                const mm = String(endDate.getMonth() + 1).padStart(2, '0');
                const dd = String(endDate.getDate()).padStart(2, '0');
                
                endInp.value = `${yyyy}-${mm}-${dd}`;
            }
        };

        window.calcDeviation = () => {
            const target = parseFloat(document.getElementById('p-target-pct').value) || 0;
            const actual = parseFloat(document.getElementById('p-capaian-pct').value) || 0;
            const dev = actual - target;
            const devInp = document.getElementById('p-deviasi');
            if (devInp) {
                devInp.value = dev.toFixed(2) + "%";
                devInp.style.color = dev < 0 ? "#e11d48" : "#059669";
            }
        };

        window.submitLaporanPengawas = async () => {
            const btn = document.getElementById('btn-submit-laporan-pengawas');
            const origText = btn.innerHTML;
            
            // Validate image files (5 work photos must exist)
            const photoIds = ['p-foto-1', 'p-foto-2', 'p-foto-3', 'p-foto-4', 'p-foto-5'];
            for (let id of photoIds) {
                if (!document.getElementById(id).files[0]) {
                    return alert("Mohon lengkapi ke-5 foto progres pekerjaan harian.");
                }
            }
            if (!document.getElementById('p-selfie').files[0]) {
                return alert("Mohon lampirkan foto selfie pelapor.");
            }

            btn.innerHTML = `<i class="animate-spin" data-lucide="loader-2"></i> MENGIRIM...`;
            btn.disabled = true;
            window.refreshIcons();

            try {
                // Helper to convert file
                const getBase64 = (file) => new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.readAsDataURL(file);
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = error => reject(error);
                });

                const selfieBase64 = await getBase64(document.getElementById('p-selfie').files[0]);
                const workPhotos = [];
                for (let id of photoIds) {
                    workPhotos.push(await getBase64(document.getElementById(id).files[0]));
                }

                const data = {
                    tanggal: document.getElementById('p-tgl').value,
                    jam: document.getElementById('p-jam').value,
                    nama: document.getElementById('p-nama').value,
                    jabatan: document.getElementById('p-jabatan').value,
                    selfie: selfieBase64,
                    cuaca: document.getElementById('p-cuaca').value,
                    pekerja: parseInt(document.getElementById('p-pekerja').value) || 0,
                    mandor_hadir: document.getElementById('p-mandor').checked,
                    detail_pekerjaan: document.getElementById('p-detail-kerja').value,
                    material: document.getElementById('p-material').value,
                    kendala: document.getElementById('p-kendala').value,
                    foto_progres: workPhotos,
                    is_weekly: document.getElementById('p-is-weekly').checked,
                    target_pct: parseFloat(document.getElementById('p-target-pct').value) || 0,
                    capaian_pct: parseFloat(document.getElementById('p-capaian-pct').value) || 0,
                    deviasi: document.getElementById('p-deviasi').value,
                    coords: document.getElementById('p-coords').value,
                    role: currentRole,
                    unit_id: currentUnitId,
                    pekerjaan: localStorage.getItem('pengawas_project') || "Pekerjaan Umum",
                    created_at: serverTimestamp(),
                    nilaiField: {}
                };

                // Collect Dynamic Fields
                const dynInputs = document.querySelectorAll('.pengawas-dynamic-input');
                let validationError = null;
                dynInputs.forEach(inp => {
                    const fieldId = inp.getAttribute('data-field-id');
                    const isRequired = inp.getAttribute('data-required') === 'true';
                    const label = inp.getAttribute('data-label');
                    const val = inp.value.trim();
                    
                    if (isRequired && !val) {
                        validationError = `Field "${label}" wajib diisi.`;
                        inp.classList.add('border-rose-500', 'bg-rose-50');
                    }
                    if (fieldId) data.nilaiField[fieldId] = val;
                });

                if (validationError) {
                    btn.innerHTML = origText;
                    btn.disabled = false;
                    return alert(validationError);
                }

                window.invalidateCache(); await addDoc(collection(db, "pkm_pengawas_reports"), data);
                
                alert("Laporan berhasil dikirim!");
                document.getElementById('form-laporan-pengawas').reset();
                // Clear previews
                document.querySelectorAll('img[id^="prev-"], #selfie-preview').forEach(img => {
                    img.src = "";
                    img.classList.add('hidden');
                });
                document.querySelectorAll('div[id$="-placeholder"]').forEach(div => div.classList.remove('hidden'));
                
                window.switchView('sarpras');
            } catch (e) {
                console.error("Submit Error:", e);
                alert("Gagal mengirim laporan: " + e.message);
            } finally {
                btn.innerHTML = origText;
                btn.disabled = false;
                window.refreshIcons();
            }
        };

        // MONITORING PENGAWAS LOGIC
        window.loadMonitoringPengawas = async () => {
            const listParent = document.getElementById('mon-pengawas-list');
            const projectFilter = document.getElementById('mon-filter-project');
            const selectedProject = projectFilter ? projectFilter.value : '';

            try {
                if (listParent) listParent.innerHTML = '<tr><td colspan="6" class="p-12 text-center text-slate-400 font-bold animate-pulse">MEMUAT DATA...</td></tr>';
                
                let q = query(collection(db, "pkm_pengawas_reports"), orderBy("created_at", "desc"));
                if (selectedProject) {
                    q = query(collection(db, "pkm_pengawas_reports"), 
                              where("pekerjaan", "==", selectedProject),
                              orderBy("created_at", "desc"));
                }
                
                const snap = await getDocs(q);
                
                // Populate Filter Project if needed
                if (projectFilter && projectFilter.options.length <= 1) {
                    const accSnap = await getDocs(query(collection(db, "pkm_pengawas_accounts"), orderBy("pekerjaan", "asc")));
                    accSnap.forEach(d => {
                        const opt = document.createElement('option');
                        opt.value = d.data().pekerjaan;
                        opt.textContent = d.data().pekerjaan;
                        projectFilter.appendChild(opt);
                    });
                }

                if (listParent) listParent.innerHTML = '';
                
                if (snap.empty) {
                    listParent.innerHTML = '<tr><td colspan="6" class="p-12 text-center text-slate-400 font-bold uppercase tracking-widest">Belum ada laporan masuk</td></tr>';
                    return;
                }

                let totalReports = 0;
                let totalCapaian = 0;
                let totalDeviasi = 0;
                const weatherMap = {};

                snap.forEach(d => {
                    const r = d.data();
                    const tr = document.createElement('tr');
                    
                    totalReports++;
                    totalCapaian += (r.capaian_pct || 0);
                    totalDeviasi += parseFloat(r.deviasi || 0);
                    weatherMap[r.cuaca] = (weatherMap[r.cuaca] || 0) + 1;

                    tr.innerHTML = `
                        <td class="font-black text-slate-600">${sanitize(window.formatDateID(r.tanggal) || '-')}</td>
                        <td class="font-black text-indigo-600">${sanitize(r.pekerjaan || 'Pekerjaan Umum')}</td>
                        <td class="font-bold text-slate-700">${sanitize(r.nama || '-')}</td>
                        <td class="text-center">
                            <span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 font-black text-[10px] border border-emerald-100">${sanitize(r.capaian_pct || 0)}%</span>
                        </td>
                        <td class="text-center font-bold text-slate-500 uppercase text-[10px]">${sanitize(r.cuaca || '-')}</td>
                        <td class="text-right">
                            <button onclick="window.showReportDetail('${d.id}')" class="px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg font-black text-[10px] uppercase hover:bg-indigo-600 hover:text-white transition-all">Detail</button>
                        </td>
                    `;
                    listParent.appendChild(tr);
                });

                // Update Stats
                document.getElementById('mon-stat-total').textContent = totalReports;
                document.getElementById('mon-stat-capaian').textContent = (totalCapaian / (totalReports || 1)).toFixed(2) + "%";
                document.getElementById('mon-stat-deviasi').textContent = (totalDeviasi / (totalReports || 1)).toFixed(2) + "%";
                
                let bestCuaca = "-";
                let maxW = 0;
                for (let w in weatherMap) {
                    if (weatherMap[w] > maxW) {
                        maxW = weatherMap[w];
                        bestCuaca = w;
                    }
                }
                document.getElementById('mon-stat-cuaca').textContent = bestCuaca;

            } catch (e) {
                console.error("Load Monitoring Error:", e);
                if (listParent) listParent.innerHTML = `<tr><td colspan="6" class="p-12 text-center text-rose-500 font-bold">Error: ${e.message}</td></tr>`;
            }
        };

        window.showReportDetail = async (id) => {
            try {
                const d = await getDoc(doc(db, "pkm_pengawas_reports", id));
                if (!d.exists()) return;
                const r = d.data();

                document.getElementById('det-p-tgl').textContent = window.formatDateID(r.tanggal);
                document.getElementById('det-p-proyek').textContent = r.pekerjaan || "Pekerjaan Umum";
                document.getElementById('det-p-nama').textContent = r.nama || "-";
                document.getElementById('det-p-cuaca').textContent = r.cuaca || "-";
                document.getElementById('det-p-pekerja').textContent = (r.pekerja || 0) + " Orang";
                document.getElementById('det-p-mandor').textContent = r.mandor_hadir ? "HADIR" : "TIDAK HADIR";
                document.getElementById('det-p-detail').textContent = r.detail_pekerjaan || "-";
                document.getElementById('det-p-material').textContent = r.material || "-";
                document.getElementById('det-p-kendala').textContent = r.kendala || "-";
                document.getElementById('det-p-coords').textContent = r.coords || "Lokasi tidak tersedia";

                // DYNAMIC FIELDS RENDER
                const dynamicBox = document.getElementById('det-p-dynamic-fields');
                if (dynamicBox) {
                    dynamicBox.innerHTML = '';
                    const nilai = r.nilaiField || {};
                    if (Object.keys(nilai).length > 0) {
                        try {
                            const fieldsSnap = await getDocs(query(collection(db, "customFields"), where("targetGroup", "==", "LAPORAN PENGAWAS")));
                            let fields = [];
                            fieldsSnap.forEach(fDoc => fields.push({ id: fDoc.id, ...fDoc.data() }));
                            fields.sort((a,b) => (a.order || 0) - (b.order || 0));

                            fields.forEach(f => {
                                const val = nilai[f.id];
                                if (val && val !== '-' && val !== '.') {
                                    const div = document.createElement('div');
                                    div.className = "p-3 rounded-xl bg-slate-50 border border-slate-100";
                                    div.innerHTML = `
                                        <p class="text-[11px] font-black uppercase text-slate-400 tracking-widest mb-0.5">${f.label}</p>
                                        <p class="text-xs font-bold text-slate-700">${val}</p>
                                    `;
                                    dynamicBox.appendChild(div);
                                }
                            });
                        } catch (err) {
                            console.error("Error loading dynamic labels:", err);
                        }
                    }
                }

                // FETCH PROJECT/CONTRACT METADATA
                const contractBox = document.getElementById('det-p-contract-info');
                if (contractBox) {
                    try {
                        const q = query(collection(db, "pkm_pengawas_accounts"), where("pekerjaan", "==", r.pekerjaan));
                        const accSnap = await getDocs(q);
                        if (!accSnap.empty) {
                            const acc = accSnap.docs[0].data();
                            contractBox.classList.remove('hidden');
                            document.getElementById('det-p-c-perusahaan').textContent = acc.kon_perusahaan || "-";
                            document.getElementById('det-p-c-direktur').textContent = acc.kon_direktur || "-";
                            document.getElementById('det-p-c-spk').textContent = acc.spk_no || "-";
                            document.getElementById('det-p-c-spmk').textContent = acc.spmk_no || "-";
                            document.getElementById('det-p-c-awal').textContent = window.formatDateID(acc.tgl_awal) || "-";
                            document.getElementById('det-p-c-akhir').textContent = window.formatDateID(acc.tgl_akhir) || "-";
                            document.getElementById('det-p-c-kp-perusahaan').textContent = acc.kp_perusahaan || "-";
                            document.getElementById('det-p-c-kp-leader').textContent = acc.kp_leader || "-";
                        } else {
                            contractBox.classList.add('hidden');
                        }
                    } catch (accErr) {
                        console.warn("Project metadata not found:", accErr);
                        contractBox.classList.add('hidden');
                    }
                }
                
                const mapsLink = document.getElementById('det-p-maps-link');
                if (r.coords) {
                    mapsLink.href = `https://www.google.com/maps?q=${r.coords}`;
                    mapsLink.classList.remove('hidden');
                } else {
                    mapsLink.classList.add('hidden');
                }

                // Images
                document.getElementById('det-p-selfie').src = r.selfie || "";
                const photoBox = document.getElementById('det-p-work-photos');
                photoBox.innerHTML = '';
                if (r.foto_progres) {
                    r.foto_progres.forEach((url, idx) => {
                        const div = document.createElement('div');
                        div.className = 'aspect-square rounded-xl overflow-hidden bg-slate-100 border border-slate-200 cursor-zoom-in group';
                        const optimized = window.optimizeCloudinaryUrl(url, 400);
                        div.innerHTML = `<img src="${optimized}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" loading="lazy">`;
                        photoBox.appendChild(div);
                    });
                }

                // Weekly
                const weeklyBox = document.getElementById('det-p-weekly-box');
                if (r.is_weekly) {
                    weeklyBox.classList.remove('hidden');
                    document.getElementById('det-p-target').textContent = (r.target_pct || 0) + "%";
                    document.getElementById('det-p-capaian').textContent = (r.capaian_pct || 0) + "%";
                    const devi = parseFloat(r.deviasi || 0);
                    const deviEl = document.getElementById('det-p-devi');
                    deviEl.textContent = (devi >= 0 ? "+" : "") + devi + "%";
                    deviEl.className = "text-xl font-black " + (devi < 0 ? "text-rose-600" : "text-emerald-600");
                } else {
                    weeklyBox.classList.add('hidden');
                }

                const modal = document.getElementById('modal-detail-pengawas');
                modal.classList.remove('hidden');
                modal.classList.add('flex');
                window.refreshIcons();
            } catch (e) {
                alert("Gagal memuat detail: " + e.message);
            }
        };

        window.closeDetailPengawas = () => {
            const modal = document.getElementById('modal-detail-pengawas');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        };

        window.openDetailPhoto = (url) => {
            if (window.nativeLightbox) {
                const lb = document.getElementById('native-lightbox');
                const img = document.getElementById('lightbox-img');
                img.src = url;
                lb.classList.remove('hidden');
                lb.classList.add('flex');
                setTimeout(() => lb.classList.add('opacity-100'), 10);
            } else {
                window.open(url, '_blank');
            }
        };

        // AUTH UI
        window.toggleAuthModal = (show) => {
            try {
                const modal = document.getElementById('auth-modal');
                if (!modal) return;
                modal.classList.toggle('hidden', !show);
                modal.classList.toggle('flex', show);
                if (show) {
                    window.backToRoles();
                }
            } catch (e) {
                console.error("Gagal membuka Modal Login:", e);
            }
        };

        // AUTH NAVIGATION & UI
        window.switchAuthStep = (step) => {
            const roleEl = document.getElementById('auth-step-role');
            const loginEl = document.getElementById('auth-step-login');
            const signupEl = document.getElementById('auth-step-signup');

            if (roleEl) roleEl.classList.add('hidden');
            if (loginEl) loginEl.classList.add('hidden');
            if (signupEl) signupEl.classList.add('hidden');

            // Reset inputs on step change for privacy
            if (document.getElementById('auth-email')) document.getElementById('auth-email').value = "";
            if (document.getElementById('auth-pass')) document.getElementById('auth-pass').value = "";
            if (document.getElementById('auth-unit-name-visual')) document.getElementById('auth-unit-name-visual').value = "";
            if (document.getElementById('auth-pengawas-name')) document.getElementById('auth-pengawas-name').value = "";
            
            const boxPengawas = document.getElementById('box-pengawas');
            if (boxPengawas) boxPengawas.classList.add('hidden');

            const target = document.getElementById('auth-step-' + step);
            if (target) target.classList.remove('hidden');
            window.refreshIcons();
        };

        window.selectAuthRole = (role) => {
            document.getElementById('auth-role').value = role;
            window.switchAuthStep('login');

            // Explicit clear again to be safe
            if (document.getElementById('auth-email')) document.getElementById('auth-email').value = "";
            if (document.getElementById('auth-pass')) document.getElementById('auth-pass').value = "";

            const titleEl = document.getElementById('login-form-title');
            const boxUnit = document.getElementById('box-unit');
            const boxEmail = document.getElementById('box-email');
            const emailLabel = document.getElementById('auth-email-label');
            const emailInp = document.getElementById('auth-email');

            if (role === 'admin') {
                titleEl.innerText = "Login Master Admin";
                boxUnit.classList.add('hidden');
                boxEmail.classList.remove('hidden');
                emailLabel.innerText = "Email Admin";
                emailInp.placeholder = "admin@domain.com";
            } else if (role === 'sub_admin') {
                titleEl.innerText = "Updating Data Puskesmas";
                boxUnit.classList.remove('hidden');
                boxEmail.classList.add('hidden');
                loadUnitsForAuth();
            } else if (role === 'user') {
                titleEl.innerText = "Akses Lintas Sektor";
                boxUnit.classList.add('hidden');
                boxEmail.classList.remove('hidden');
                emailLabel.innerText = "ID Akun Sektor";
                emailInp.placeholder = "Masukkan ID (cth: bappeda_01)";
            } else if (role === 'sarpras') {
                titleEl.innerText = "Login Tim Kerja Sarpras";
                boxUnit.classList.add('hidden');
                boxEmail.classList.remove('hidden');
                emailLabel.innerText = "ID Tim (Optional)";
                emailInp.placeholder = "ID Sarpras";
            } else if (role === 'pengawas') {
                titleEl.innerText = "Login Pengawas Konstruksi";
                boxUnit.classList.add('hidden');
                boxEmail.classList.add('hidden');
                const boxPengawas = document.getElementById('box-pengawas');
                if (boxPengawas) boxPengawas.classList.remove('hidden');
                window.loadProjectsForAuth();
            }
            window.refreshIcons();
        };

        window.backToRoles = () => {
            window.switchAuthStep('role');
        };

        async function loadUnitsForAuth() {
            try {
                const datalist = document.getElementById('auth-unit-list');
                if (!datalist) return;
                datalist.innerHTML = '';
                window.authUnitMap = {};

                const q = query(collection(db, "pkm_units"), where("type", "==", "PUSKESMAS"));
                const snap = await getDocs(q);
                snap.forEach(d => {
                    const u = d.data();
                    datalist.innerHTML += `<option value="${u.name}"></option>`;
                    window.authUnitMap[u.name] = d.id;
                });
            } catch (e) {
                console.error("Gagal memuat daftar unit:", e);
            }
        }

        window.loadProjectsForAuth = async function loadProjectsForAuth() {
            try {
                const select = document.getElementById('auth-pengawas-project');
                if (!select) return;
                select.innerHTML = '<option value="">-- Pilih Pekerjaan --</option>';
                
                const snap = await getDocs(query(collection(db, "pkm_pengawas_accounts"), orderBy("created_at", "desc")));
                snap.forEach(d => {
                    const acc = d.data();
                    select.innerHTML += `<option value="${acc.pekerjaan}">${acc.pekerjaan}</option>`;
                });
            } catch (e) {
                console.error("Gagal memuat daftar pekerjaan:", e);
            }
        }

        window.peekPassword = () => {
            window.genericPeek('auth-pass', 'eye-icon');
        };

        window.genericPeek = (inputId, iconId) => {
            const inp = document.getElementById(inputId);
            const icon = document.getElementById(iconId);
            if (!inp || !icon) return;
            const isPass = inp.type === 'password';
            inp.type = isPass ? 'text' : 'password';
            icon.setAttribute('data-lucide', isPass ? 'eye-off' : 'eye');
            window.refreshIcons();
        };

        // SIGN UP LOGIC (FOR MASYARAKAT)
        window.handleSignUp_v2 = async () => {
            console.log("[Auth] handleSignUp_v2 execution start");
            
            const uEl = document.getElementById('signup-username');
            const lEl = document.getElementById('signup-label');
            const p1El = document.getElementById('signup-pass1');
            const p2El = document.getElementById('signup-pass2');

            // Reset borders
            [uEl, lEl, p1El, p2El].forEach(el => {
                if(el) el.classList.remove('border-red-500', 'bg-red-50');
                if(el) el.classList.add('border-slate-100', 'bg-slate-50');
            });

            if (!uEl || !lEl || !p1El || !p2El) {
                console.error("[Auth] Signup fields missing!");
                return;
            }

            const username = uEl.value.trim();
            const label = lEl.value.trim();
            const pass1 = p1El.value;
            const pass2 = p2El.value;

            if (!username) {
                uEl.classList.add('border-red-500', 'bg-red-50');
                return alert("Username tidak boleh kosong.");
            }
            if (username.length < 3) {
                uEl.classList.add('border-red-500', 'bg-red-50');
                return alert("Username minimal 3 karakter.");
            }
            if (!label) {
                lEl.classList.add('border-red-500', 'bg-red-50');
                return alert("Nama Instansi / Sektor tidak boleh kosong.");
            }
            if (!pass1) {
                p1El.classList.add('border-red-500', 'bg-red-50');
                return alert("Kata sandi tidak boleh kosong.");
            }
            if (!pass2) {
                p2El.classList.add('border-red-500', 'bg-red-50');
                return alert("Konfirmasi kata sandi tidak boleh kosong.");
            }
            
            if (pass1 !== pass2) {
                p1El.classList.add('border-red-500', 'bg-red-50');
                p2El.classList.add('border-red-500', 'bg-red-50');
                alert("sandi tidak sama ulangi lagi");
                return;
            }

            try {
                // Check if username exists
                const q = query(collection(db, "pkm_public_users"), where("username", "==", username.toLowerCase()));
                const snap = await getDocs(q);
                if (!snap.empty) {
                    uEl.classList.add('border-red-500', 'bg-red-50');
                    return alert("Username '" + username + "' sudah terdaftar. Silakan pilih nama lain.");
                }

                // Create User (Initially Unverified)
                const data = {
                    username: username.toLowerCase(),
                    label: label,
                    password: pass1,
                    type: "LINTAS_SEKTOR",
                    verified: false,
                    created_at: new Date()
                };

                window.invalidateCache(); await addDoc(collection(db, "pkm_public_users"), data);
                alert("Pendaftaran Berhasil! Akun Anda sedang dalam proses verifikasi oleh Admin. Silakan coba login kembali setelah disetujui.");

                // Reset fields and go back to login step for 'user' role
                uEl.value = "";
                lEl.value = "";
                p1El.value = "";
                p2El.value = "";
                window.selectAuthRole('user');
            } catch (e) {
                console.error("Gagal Daftar:", e);
                alert("Terjadi kesalahan teknis saat mendaftar: " + e.message);
            }
        };

        // [FIXED] Duplicate signup listener removed — single binding at line ~3537

        // AUTH LOGIC
        window.handleLogin_v2 = async () => {
            console.log("[Auth] handleLogin_v2 execution start");
            const role = document.getElementById('auth-role').value;
            const pass = document.getElementById('auth-pass').value;
            const inputId = document.getElementById('auth-email').value.trim();
            const emailEl = document.getElementById('auth-email');
            const passEl = document.getElementById('auth-pass');

            // Reset borders
            [emailEl, passEl].forEach(el => {
                if(el) el.classList.remove('border-amber-500', 'bg-amber-50', 'border-red-500', 'bg-red-50');
                if(el) el.classList.add('border-slate-100', 'bg-slate-50');
            });

            if (!pass) return alert("Kata sandi tidak boleh kosong.");

            try {
                if (role === 'sub_admin') {
                    const visualValue = document.getElementById('auth-unit-name-visual').value;
                    const unitId = window.authUnitMap ? window.authUnitMap[visualValue] : null;
                    if (!unitId) return alert("Silakan ketik dan pilih nama Puskesmas yang valid dari daftar.");

                    const unitDoc = await getDoc(doc(db, "pkm_units", unitId));
                    if (!unitDoc.exists()) return alert("Unit tidak ditemukan.");

                    if (unitDoc.data().password === pass) {
                        currentRole = 'sub_admin';
                        currentUnitId = unitId;
                        localStorage.setItem('sub_admin_unit', unitId);
                        document.getElementById('nav-user-name').textContent = "Updating Data: " + unitDoc.data().name;
                        document.getElementById('nav-role-label').textContent = "UPDATING DATA";
                        localStorage.removeItem('active_view');
                        applyAccess();
                        toggleAuthModal(false);
                        return;
                    } else {
                        passEl.classList.add('border-red-500', 'bg-red-50');
                        return alert("Password salah! Pastikan Anda menggunakan sandi unit yang benar.");
                    }
                }

                if (role === 'user') {
                    if (!inputId) return alert("ID Akun Sektor tidak boleh kosong.");

                    const q = query(collection(db, "pkm_public_users"), where("username", "==", inputId.toLowerCase()));
                    const snap = await getDocs(q);

                    if (snap.empty) {
                        emailEl.classList.add('border-red-500', 'bg-red-50');
                        return alert("ID Akun Sektor tidak ditemukan.");
                    }

                    let validAuth = false;
                    let isVerified = false;
                    snap.forEach(d => {
                        if (d.data().password === pass) {
                            validAuth = true;
                            if (d.data().verified === true) isVerified = true;
                        }
                    });

                    if (validAuth) {
                        if (!isVerified) {
                            emailEl.classList.add('border-amber-500', 'bg-amber-50');
                            passEl.classList.add('border-amber-500', 'bg-amber-50');
                            return alert("akun anda belum disetujui admin");
                        }
                        currentRole = 'user';
                        currentUnitId = null;
                        localStorage.setItem('public_user_session', 'true');
                        document.getElementById('nav-user-name').textContent = "Akses Lintas Sektor";
                        document.getElementById('nav-role-label').textContent = "Sektor Terkait";
                        localStorage.removeItem('active_view');
                        applyAccess();
                        toggleAuthModal(false);
                        return;
                    } else {
                        passEl.classList.add('border-red-500', 'bg-red-50');
                        return alert("Password salah untuk akun Sektor tersebut!");
                    }
                }

                if (role === 'admin') {
                    if (!inputId || inputId.indexOf('@') === -1) return alert("Format email admin tidak valid.");

                    const cred = await signInWithEmailAndPassword(auth, inputId, pass);
                    const userMeta = await getDoc(doc(db, "pkm_users", cred.user.uid));

                    if (userMeta.exists() || inputId === "ganidollar@gmail.com") {
                        currentRole = 'admin';
                        currentUnitId = null;
                        document.getElementById('nav-user-name').textContent = "Master Admin";
                        document.getElementById('nav-role-label').textContent = "PUSKESMAS ADMIN";
                        localStorage.removeItem('active_view');
                        applyAccess();
                        toggleAuthModal(false);
                        return;
                    } else {
                        alert("Akun Anda tidak memiliki hak akses dashboard.");
                    }
                }

                if (role === 'sarpras') {
                    const sarprasDoc = await getDoc(doc(db, "pkm_settings", "sarpras_auth"));
                    const validPass = sarprasDoc.exists() ? sarprasDoc.data().password : "Sarpras123"; // Default

                    if (pass === validPass) {
                        currentRole = 'sarpras';
                        currentUnitId = null;
                        localStorage.setItem('sarpras_session', 'true');
                        document.getElementById('nav-user-name').textContent = "Tim Kerja Sarpras";
                        document.getElementById('nav-role-label').textContent = "SARPRAS TEAM";
                        localStorage.removeItem('active_view');
                        applyAccess();
                        toggleAuthModal(false);
                        return;
                    } else {
                        passEl.classList.add('border-red-500', 'bg-red-50');
                        return alert("Password Tim Sarpras salah!");
                    }
                }

                if (role === 'pengawas') {
                    const selectedProject = document.getElementById('auth-pengawas-project').value;
                    const reporterName = document.getElementById('auth-pengawas-name').value.trim();
                    
                    if (!selectedProject || !reporterName) {
                        return alert("Silakan pilih pekerjaan dan masukkan nama Anda.");
                    }

                    // Validate against project-specific account
                    const q = query(collection(db, "pkm_pengawas_accounts"), 
                                    where("pekerjaan", "==", selectedProject),
                                    where("password", "==", pass));
                    const snap = await getDocs(q);

                    if (!snap.empty) {
                        currentRole = 'pengawas';
                        currentUnitId = null;
                        
                        localStorage.setItem('pengawas_session', 'true');
                        localStorage.setItem('pengawas_project', selectedProject);
                        localStorage.setItem('pengawas_name', reporterName);
                        
                        document.getElementById('nav-user-name').textContent = "Pengawas: " + selectedProject;
                        document.getElementById('nav-role-label').textContent = "FIELD SUPERVISOR";
                        
                        localStorage.removeItem('active_view');
                        applyAccess();
                        toggleAuthModal(false);
                        return;
                    } else {
                        passEl.classList.add('border-red-500', 'bg-red-50');
                        return alert("Password salah untuk pekerjaan yang dipilih!");
                    }
                }
            } catch (e) {
                console.error("Login Gagal:", e);
                alert("Login Gagal: " + (e.message));
            }
        };

        // Attach listeners for Signup & Login (More reliable than onclick)
        setTimeout(() => {
            const btnSignup = document.getElementById('btn-do-signup');
            const btnLogin = document.getElementById('btn-do-login');
            const passInp = document.getElementById('auth-pass');

            if (btnSignup) {
                btnSignup.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    window.handleSignUp_v2();
                });
            }
            if (btnLogin) {
                btnLogin.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    window.handleLogin_v2();
                });
            }
            if (passInp) {
                passInp.addEventListener('keyup', (e) => {
                    if (e.key === 'Enter') window.handleLogin_v2();
                });
            }
            console.log("[Auth] Listeners attached via IDs.");
        }, 800);

        window.applyAccess = () => {
            const loginWrap = document.getElementById('public-login-wrap');
            const nav = document.getElementById('top-nav');

            if (loginWrap) loginWrap.classList.add('hidden');
            if (nav) nav.classList.remove('hidden');

            const savedView = localStorage.getItem('active_view');
            const roleViews = {
                'admin': ['admin', 'user', 'monitoring-pengawas', 'download-laporan', 'public', 'portal'],
                'sub_admin': ['subadmin', 'user', 'download-laporan', 'public', 'portal'],
                'user': ['portal', 'user', 'public'],
                'sarpras': ['sarpras', 'download-laporan', 'kegiatan-sarpras', 'query-data', 'monitoring-pengawas', 'user', 'public', 'portal'],
                'pengawas': ['laporan-pengawas', 'user', 'public', 'portal']
            };

            // If we have a saved view and it's valid for this role, use it
            if (savedView && roleViews[currentRole] && roleViews[currentRole].includes(savedView)) {
                window.switchView(savedView);
            } else {
                // Fallback to default role views
                if (currentRole === 'admin') {
                    window.switchView('admin');
                }
                else if (currentRole === 'sub_admin') {
                    window.switchView('subadmin');
                }
                else if (currentRole === 'user') {
                    window.switchView('portal');
                }
                else if (currentRole === 'sarpras') {
                    window.switchView('sarpras');
                }
                else if (currentRole === 'pengawas') {
                    const savedProject = localStorage.getItem('pengawas_project');
                    if (savedProject) document.getElementById('nav-user-name').textContent = "Pengawas: " + savedProject;
                    window.switchView('laporan-pengawas');
                }
            }
        };

        window.loadPortalState = async () => {
            try {
                const datalist = document.getElementById('portal-datalist');
                const inputField = document.getElementById('portal-unit-select');
                if (!datalist || !inputField) return;
                datalist.innerHTML = '';
                inputField.value = '';

                window.portalUnitMap = {};

                const q = query(collection(db, "pkm_units"), where("type", "==", "PUSKESMAS"));
                const snap = await getDocs(q);
                let rawList = [];
                snap.forEach(s => rawList.push({ id: s.id, ...s.data() }));

                // Sort alphanumerically
                rawList.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

                rawList.forEach(u => {
                    datalist.innerHTML += `<option value="${u.name}"></option>`;
                    window.portalUnitMap[u.name] = u.id;
                });
            } catch (e) { console.error("Portal Data Fetch Error:", e); }
        };

        window.launchPortalView = () => {
            const visualValue = document.getElementById('portal-unit-select').value;
            const unitId = window.portalUnitMap ? window.portalUnitMap[visualValue] : null;

            if (!unitId) return alert("Hap! Silakan ketik nama Puskesmas yang valid dan pilih dari rekomendasi kotak seleksi.");

            currentUnitId = unitId;
            localStorage.setItem('public_target_unit', currentUnitId); // Simpan status halaman aktif
            window.switchView('user');
        };

        window.previewCurrentUnitEtalase = () => {
            const adminUnit = localStorage.getItem('sub_admin_unit');
            if (!adminUnit) return alert("Sesi unit tidak ditemukan. Silakan login ulang.");

            currentUnitId = adminUnit;
            localStorage.setItem('public_target_unit', currentUnitId);
            window.switchView('user');
        };

        window.openAdminEtalase = async () => {
            // Pick first unit or random one if none active
            if (!currentUnitId) {
                const q = query(collection(db, "pkm_units"), where("type", "==", "PUSKESMAS"), limit(1));
                const snap = await getDocs(q);
                if (!snap.empty) {
                    currentUnitId = snap.docs[0].id;
                    localStorage.setItem('public_target_unit', currentUnitId);
                }
            }
            if (!currentUnitId) return alert("Belum ada data Puskesmas untuk ditampilkan.");
            window.switchView('user');
        };

        window.adminSwitchUnit = (unitId) => {
            if (!unitId) return;
            currentUnitId = unitId;
            localStorage.setItem('public_target_unit', currentUnitId);
            loadPublicDashboard();
        };

        // ADMIN DATA
        window.toggleVillages = (unitId) => {
            const container = document.getElementById(`villages-container-${unitId}`);
            const btn = document.getElementById(`btn-toggle-v-${unitId}`);
            if (!container || !btn) return;
            
            const isExpanded = btn.getAttribute('data-expanded') === 'true';
            const units = window.adminUnitsCache || [];
            const u = units.find(item => item.id === unitId);
            if (!u) return;
            
            const villages = u.wilayah_desa || [];
            
            if (isExpanded) {
                const maxV = 2;
                const truncated = villages.slice(0, maxV);
                const diff = villages.length - maxV;
                container.innerHTML = `
                    ${truncated.map(v => `<span class="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 text-[11px] font-black rounded border border-emerald-100">${v}</span>`).join('')}
                    <button onclick="window.toggleVillages('${unitId}')" id="btn-toggle-v-${unitId}" class="text-blue-600 font-black text-[11px] hover:underline cursor-pointer ml-1 select-none">[... +${diff} Desa]</button>
                `;
            } else {
                container.innerHTML = `
                    ${villages.map(v => `<span class="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 text-[11px] font-black rounded border border-emerald-100">${v}</span>`).join('')}
                    <button onclick="window.toggleVillages('${unitId}')" id="btn-toggle-v-${unitId}" data-expanded="true" class="text-rose-600 font-black text-[11px] hover:underline cursor-pointer ml-1 select-none">[Sembunyikan]</button>
                `;
            }
        };

        window.handleWilkerSync = async (input) => {
            const file = input.files[0];
            if (!file) return;
            
            if (!(await window.showConfirm("Hati-hati! Fitur ini akan mencocokkan nama Puskesmas di CSV dengan database dan memperbarui daftar Wilayah Kerja Desa secara permanen. Lanjutkan?")) ){
                input.value = '';
                return;
            }

            const reader = new FileReader();
            reader.onload = async (e) => {
                const text = e.target.result;
                try {
                    const rows = text.split('\n');
                    const mapping = {};
                    rows.forEach(row => {
                        const cols = row.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
                        if (cols.length < 3) return;
                        const pkmName = cols[1];
                        const desaName = cols[2];
                        if (!pkmName || !desaName || pkmName === "PUSKESMAS" || pkmName === "WILAYAH KERJA PUSKESMAS") return;
                        if (!mapping[pkmName]) mapping[pkmName] = [];
                        mapping[pkmName].push(desaName);
                    });

                    const pkmNames = Object.keys(mapping);
                    if (pkmNames.length === 0) throw new Error("Format CSV tidak didengar atau tidak ada data yang terbaca.");

                    const btn = document.querySelector('button[onclick*="wilker-import-input"]');
                    const orig = btn.innerHTML;
                    btn.innerHTML = `<i class="animate-spin" data-lucide="refresh-cw"></i> SINKRONISASI...`;
                    btn.disabled = true;

                    const snap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                    const allUnits = [];
                    snap.forEach(d => allUnits.push({ id: d.id, ...d.data() }));

                    const batch = writeBatch(db);
                    let matchCount = 0;

                    pkmNames.forEach(csvPkmName => {
                        const normalizedCSV = csvPkmName.toLowerCase().replace(/puskesmas\s+/g, '').trim();
                        const match = allUnits.find(u => {
                            const normalizedDb = u.name.toLowerCase().replace(/puskesmas\s+/g, '').trim();
                            return normalizedDb === normalizedCSV;
                        });

                        if (match) {
                            batch.update(doc(db, "pkm_units", match.id), { wilayah_desa: mapping[csvPkmName] });
                            matchCount++;
                        }
                    });

                    await batch.commit();
                    btn.innerHTML = orig;
                    btn.disabled = false;
                    window.refreshIcons();
                    alert(`BERHASIL! ${matchCount} Unit Puskesmas berhasil disinkronkan dengan total ${Object.values(mapping).flat().length} Desa.`);
                    window.loadAdminData();
                } catch (err) {
                    alert("Gagal sinkronisasi: " + err.message);
                }
            };
            reader.readAsText(file);
            input.value = '';
        };

        window.loadAdminData = async () => {
            try {
                // Kita ambil tanpa orderBy server supaya data tidak hilang/terfilter jika tidak punya sortOrder
                const snap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                const parent = document.getElementById('admin-unit-list');
                const userParent = document.getElementById('admin-user-list');
                if (!parent) return;
                parent.innerHTML = '';
                if (userParent) userParent.innerHTML = '';

                // Konversi ke array untuk pengurutan di sisi browser
                let units = [];
                snap.forEach(d => units.push({ id: d.id, ...d.data() }));
                window.adminUnitsCache = units; // Cache for village toggles

                // Urutkan di browser (jauh lebih aman)
                units.sort((a, b) => (a.sortOrder || 999) - (b.sortOrder || 999));

                // [PHASE 3] Pagination State
                window.adminLimit = window.adminLimit || 15;
                const visibleUnits = units.slice(0, window.adminLimit);
                const hasMore = window.adminLimit < units.length;

                visibleUnits.forEach((u, idx) => {
                    const villages = u.wilayah_desa || [];
                    const maxV = 2;
                    const truncated = villages.slice(0, maxV);
                    const diff = villages.length - maxV;

                    const villageHtml = villages.length === 0 ? '<span class="text-slate-400 italic text-[10px]">Belum diatur</span>' : `
                        <div class="flex flex-wrap gap-1 max-w-[200px]" id="villages-container-${u.id}">
                            ${truncated.map(v => `<span class="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 text-[11px] font-black rounded border border-emerald-100">${v}</span>`).join('')}
                            ${diff > 0 ? `<button onclick="window.toggleVillages('${u.id}')" id="btn-toggle-v-${u.id}" class="text-blue-600 font-black text-[11px] hover:underline cursor-pointer ml-1 select-none">[... +${diff} Desa]</button>` : ''}
                        </div>
                    `;

                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                    <td class="font-black text-slate-700 text-xs">${sanitize(u.sortOrder) || (idx + 1)}</td>
                    <td class="font-bold text-slate-700 text-xs tracking-widest">${sanitize(u.kode_pkm) || '-'}</td>
                    <td class="font-bold text-slate-800">${window.toTitleCase(sanitize(u.name))}</td>
                    <td><span class="px-2 py-1 bg-slate-100 text-[12px] font-black rounded-full">${window.toTitleCase(sanitize(u.type))}</span></td>
                    <td class="text-slate-900 font-bold text-xs">${window.toTitleCase(sanitize(u.wilayah)) || '-'}</td>
                    <td class="text-slate-700 font-medium text-xs">${window.toTitleCase(sanitize(u.kecamatan)) || '-'}</td>
                    <td>${villageHtml}</td>
                    <td class="text-right">
                        <button class="p-1 text-emerald-500 hover:bg-emerald-50 rounded-lg transition-all" onclick="adminViewUnitEtalase('${u.id}')" title="Lihat Etalase"><i data-lucide="eye" style="width:12px;height:12px;display:inline-block;"></i></button>
                        <button class="p-1 text-blue-500 hover:bg-blue-50 rounded-lg transition-all" onclick="editUnit('${u.id}')"><i data-lucide="edit" style="width:12px;height:12px;display:inline-block;"></i></button>
                        <button class="p-1 text-red-500 hover:bg-red-50 rounded-lg transition-all" onclick="deleteUnit('${u.id}')"><i data-lucide="trash-2" style="width:12px;height:12px;display:inline-block;"></i></button>
                    </td>
                `;
                    parent.appendChild(tr);

                    if (userParent) {
                        const uTr = document.createElement('tr');
                        uTr.innerHTML = `
                        <td class="font-black text-slate-700 text-[11px]">${sanitize(u.sortOrder) || (idx + 1)}</td>
                        <td class="font-bold text-slate-800 text-[11px]">${window.toTitleCase(sanitize(u.name))}</td>
                        <td class="text-slate-900 font-black text-[11px] tracking-widest">${window.toTitleCase(sanitize(u.wilayah)) || '-'}</td>
                        <td><input type="text" id="pass-subadmin-${u.id}" class="w-full bg-slate-50 border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500 px-1.5 py-1 rounded-lg text-[11px] font-black tracking-widest text-emerald-700" placeholder="Password Unit" value="${sanitize(u.password) || ''}"></td>
                        <td class="text-right">
                            <button onclick="saveUserPassword('${u.id}')" class="px-2.5 py-1 bg-blue-600 text-white hover:bg-blue-700 rounded-lg text-[10px] uppercase tracking-widest font-black transition-all shadow-md shadow-blue-100">SIMPAN</button>
                        </td>
                    `;
                        userParent.appendChild(uTr);
                    }
                });

                if (hasMore) {
                    const moreTr = document.createElement('tr');
                    moreTr.innerHTML = `<td colspan="8" class="text-center py-4 bg-slate-50/50">
                        <button onclick="window.adminLimit += 15; window.loadAdminData();" class="px-6 py-2 bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 text-slate-700 font-black text-[11px] uppercase tracking-widest rounded-xl transition-all shadow-sm">⏬ Tampilkan Lebih Banyak (${units.length - window.adminLimit} sisa)</button>
                    </td>`;
                    parent.appendChild(moreTr);
                    
                    if (userParent) {
                        const uMoreTr = document.createElement('tr');
                        uMoreTr.innerHTML = `<td colspan="5" class="text-center py-4 bg-slate-50/50">
                            <button onclick="window.adminLimit += 15; window.loadAdminData();" class="px-6 py-2 bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 text-slate-700 font-black text-[11px] uppercase tracking-widest rounded-xl transition-all shadow-sm">⏬ Tampilkan Lebih Banyak</button>
                        </td>`;
                        userParent.appendChild(uMoreTr);
                    }
                }
                window.refreshIcons();
            } catch (e) {
                console.error("loadAdminData Error:", e);
                alert("Gagal memuat data admin: " + e.message);
            }
        }

        window.saveUserPassword = async (id) => {
            const passSubAdmin = document.getElementById(`pass-subadmin-${id}`).value;
            const btn = event.currentTarget;
            const orig = btn.innerText;
            btn.innerText = "TUNGGU...";
            btn.disabled = true;
            try {
                window.invalidateCache(); await updateDoc(doc(db, "pkm_units", id), {
                    password: passSubAdmin
                });
                alert("Password berhasil diperbarui!");
            } catch (e) {
                alert("Gagal menyimpan password: " + e.message);
            } finally {
                btn.innerText = orig;
                btn.disabled = false;
            }
        };

        window.loadSarprasDashboard = () => {
            // Sarpras dashboard is static — no data loading required.
            window.refreshIcons();
        };

        window.saveSarprasPassword = async () => {
            const newPass = document.getElementById('sarpras-new-pass').value.trim();
            if (!newPass) return alert("Sandi tidak boleh kosong.");
            
            const btn = document.getElementById('btn-save-sarpras-pass');
            const orig = btn.innerText;
            btn.innerText = "MENYIMPAN...";
            btn.disabled = true;

            try {
                window.invalidateCache(); await setDoc(doc(db, "pkm_settings", "sarpras_auth"), {
                    password: newPass,
                    updated_at: new Date()
                });
                alert("Password Tim Sarpras berhasil diperbarui!");
            } catch (e) {
                alert("Gagal menyimpan password: " + e.message);
            } finally {
                btn.innerText = orig;
                btn.disabled = false;
            }
        };

        window.savePengawasAccount = async () => {
            const pekerjaan = document.getElementById('p-acc-pekerjaan').value.trim();
            const password = document.getElementById('p-acc-password').value.trim();
            
            if (!pekerjaan || !password) return alert("Nama pekerjaan dan sandi wajib diisi!");
            
            const btn = event.currentTarget;
            const orig = btn.innerHTML;
            btn.innerHTML = `<i class="animate-spin" data-lucide="loader-2"></i> MENYIMPAN...`;
            btn.disabled = true;
            window.refreshIcons();

            try {
                const data = {
                    pekerjaan: pekerjaan,
                    password: password,
                    // Pelaksana
                    kon_perusahaan: document.getElementById('p-acc-kon-perusahaan').value,
                    kon_direktur: document.getElementById('p-acc-kon-direktur').value,
                    kon_pelaksana: document.getElementById('p-acc-kon-pelaksana').value,
                    // Legalitas
                    spk_no: document.getElementById('p-acc-spk-no').value,
                    spk_tgl: document.getElementById('p-acc-spk-tgl').value,
                    spmk_no: document.getElementById('p-acc-spmk-no').value,
                    spmk_tgl: document.getElementById('p-acc-spmk-tgl').value,
                    penyerahan_tgl: document.getElementById('p-acc-penyerahan-tgl').value,
                    durasi: document.getElementById('p-acc-durasi').value,
                    tgl_awal: document.getElementById('p-acc-tgl-awal').value,
                    tgl_akhir: document.getElementById('p-acc-tgl-akhir').value,
                    // Konsultan
                    kp_perusahaan: document.getElementById('p-acc-kp-perusahaan').value,
                    kp_direktur: document.getElementById('p-acc-kp-direktur').value,
                    kp_leader: document.getElementById('p-acc-kp-leader').value,
                    kp_pengawas: document.getElementById('p-acc-kp-pengawas').value,
                    
                    created_at: serverTimestamp()
                };

                window.invalidateCache(); await addDoc(collection(db, "pkm_pengawas_accounts"), data);
                alert("Akses Pekerjaan Berhasil Ditambahkan!");
                
                // Reset all inputs
                const ids = ['p-acc-pekerjaan','p-acc-password','p-acc-kon-perusahaan','p-acc-kon-direktur','p-acc-kon-pelaksana','p-acc-spk-no','p-acc-spk-tgl','p-acc-spmk-no','p-acc-spmk-tgl','p-acc-penyerahan-tgl','p-acc-durasi','p-acc-tgl-awal','p-acc-tgl-akhir','p-acc-kp-perusahaan','p-acc-kp-direktur','p-acc-kp-leader','p-acc-kp-pengawas'];
                ids.forEach(id => {
                    const el = document.getElementById(id);
                    if (el) el.value = '';
                });

                window.loadPengawasAccounts();
            } catch (e) {
                alert("Gagal menyimpan: " + e.message);
            } finally {
                btn.innerHTML = orig;
                btn.disabled = false;
                window.refreshIcons();
            }
        };

        window.loadPengawasAccounts = async () => {
            try {
                const parent = document.getElementById('admin-pengawas-acc-list');
                if (!parent) return;
                parent.innerHTML = '<tr><td colspan="3" class="p-4 text-center">Memuat...</td></tr>';
                
                const snap = await getDocs(query(collection(db, "pkm_pengawas_accounts"), orderBy("created_at", "desc")));
                parent.innerHTML = '';
                
                if (snap.empty) {
                    parent.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-slate-400">Belum ada akses pekerjaan aktif</td></tr>';
                    return;
                }

                snap.forEach(d => {
                    const acc = d.data();
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td class="px-4 py-3">${sanitize(acc.pekerjaan)}</td>
                        <td class="px-4 py-3 font-black tracking-widest text-orange-600">${sanitize(acc.password)}</td>
                        <td class="px-4 py-3 text-right">
                            <button onclick="window.deletePengawasAccount('${d.id}')" class="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition-all">
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-trash-2"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path><line x1="10" x2="10" y1="11" y2="17"></line><line x1="14" x2="14" y1="11" y2="17"></line></svg>
                            </button>
                        </td>
                    `;
                    parent.appendChild(tr);
                });
            } catch (e) {
                console.error("Load Pengawas Error:", e);
            }
        };

        window.deletePengawasAccount = async (id) => {
            if (!(await window.showConfirm("Hapus akses pekerjaan ini?"))) return;
            try {
                window.invalidateCache(); await deleteDoc(doc(db, "pkm_pengawas_accounts", id));
                window.loadPengawasAccounts();
            } catch (e) {
                alert("Gagal menghapus: " + e.message);
            }
        };

        window.clearAllPengawasAccounts = async () => {
            if (!(await window.showConfirm("PERINGATAN NUKLIR: Hapus seluruh daftar akses pekerjaan konstruksi & password secara permanen? Tindakan ini tidak dapat dibatalkan."))) return;
            
            const btn = event.currentTarget;
            const orig = btn.innerHTML;
            btn.innerHTML = `<i class="animate-spin" data-lucide="loader-2" size="12"></i> MENGHAPUS...`;
            btn.disabled = true;
            window.refreshIcons();

            try {
                const snap = await getDocs(collection(db, "pkm_pengawas_accounts"));
                if (snap.empty) {
                    alert("Daftar sudah kosong.");
                    return;
                }

                // [FIXED] Chunked batch delete — Firestore limit 500 docs per batch
                const docs = snap.docs;
                for (let i = 0; i < docs.length; i += 500) {
                    const chunk = docs.slice(i, i + 500);
                    const batch = writeBatch(db);
                    chunk.forEach(d => batch.delete(d.ref));
                    await batch.commit();
                }
                
                alert("Seluruh daftar akses pekerjaan berhasil dibersihkan!");
                window.loadPengawasAccounts();
            } catch (e) {
                alert("Gagal menghapus semua: " + e.message);
            } finally {
                btn.innerHTML = orig;
                btn.disabled = false;
                window.refreshIcons();
            }
        };

        // [FIXED] Duplicate showAdminSection removed — consolidated into single version at line ~5289

        // --- PUBLIC USERS CRUD ---
        window.loadPublicUserData = async () => {
            try {
                const parent = document.getElementById('admin-public-list');
                if (!parent) return;
                const snap = await cachedGetDocs(collection(db, "pkm_public_users"), "pkm_public_users");
                parent.innerHTML = '';

                let idx = 1;
                snap.forEach(d => {
                    const pu = { id: d.id, ...d.data() };
                    const tr = document.createElement('tr');
                    const statusBadge = pu.verified ? 
                        '<span class="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-black rounded-full">Terverifikasi</span>' : 
                        '<span class="px-2 py-0.5 bg-amber-100 text-amber-600 text-[10px] font-black rounded-full">Pending</span>';
                    
                    const verifyBtn = !pu.verified ? `
                        <span role="button" class="p-1 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all btn-admin-action cursor-pointer inline-flex items-center justify-center" title="Verifikasi Akun" data-id="${pu.id}" data-action="verify">
                            <i data-lucide="check-circle" style="width:12px;height:12px;display:inline-block;" class="pointer-events-none"></i>
                        </span>` : '';

                    tr.innerHTML = `
                    <td class="font-black text-slate-700 text-[11px]">${idx++}</td>
                    <td class="font-bold text-slate-800 text-[11px]">${pu.username}</td>
                    <td class="font-bold text-slate-800 text-[11px]">${window.toTitleCase(pu.label || '-')}</td>
                    <td class="font-black text-[11px] tracking-widest text-slate-700">${pu.password}</td>
                    <td>${statusBadge}</td>
                    <td class="text-right">
                        ${verifyBtn}
                        <span role="button" class="p-1 text-red-500 hover:bg-red-50 rounded-lg transition-all btn-admin-action cursor-pointer inline-flex items-center justify-center" title="Hapus Akun" data-id="${pu.id}" data-action="delete">
                            <i data-lucide="trash-2" style="width:12px;height:12px;display:inline-block;" class="pointer-events-none"></i>
                        </span>
                    </td>
                `;
                    parent.appendChild(tr);
                });

                if (snap.empty) {
                    parent.innerHTML = '<tr><td colspan="6" class="p-12 text-center text-slate-700 font-bold">Belum ada akun Lintas Sektor. Silakan tambah.</td></tr>';
                }
                window.refreshIcons();
            } catch (e) {
                console.error("Gagal load public users:", e);
            }
        };

        window.addPublicUserAccount = async () => {
            const username = await window.showPrompt("Masukkan Username untuk Akun Sektor (Tanpa Spasi, contoh: bappeda_01):");
            if (!username || username.trim() === '') return;
            if (username.includes(' ')) return alert("Username tidak boleh mengandung spasi!");

            const label = await window.showPrompt("Masukkan Nama Instansi / Label (Cth: Dinas Kesehatan / Bappeda / PUPR):");
            if (!label) return;

            const password = await window.showPrompt("Masukkan Password akses untuk " + username + ":");
            if (!password) return;

            try {
                // Check if username already exists
                const q = query(collection(db, "pkm_public_users"), where("username", "==", username));
                const existing = await getDocs(q);
                if (!existing.empty) return alert("Username tersebut sudah digunakan!");

                window.invalidateCache(); await addDoc(collection(db, "pkm_public_users"), {
                    username: username.toLowerCase(),
                    label: label,
                    password: password,
                    type: "LINTAS_SEKTOR",
                    verified: true,
                    created_at: new Date()
                });

                loadPublicUserData();
                alert("Berhasil menambahkan akun Sektor!");
            } catch (e) {
                alert("Gagal menambahkan akun: " + e.message);
            }
        };

        // --- GLOBAL ACTION DELEGATOR ---
        // NUCLEAR FIX: Using Span + Triple Suppression to prevent fleeting dialogs
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('.btn-admin-action');
            if (!btn) return;
            
            // Triple layer event locking
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            
            const action = btn.getAttribute('data-action');
            const id = btn.getAttribute('data-id');
            if (!id) {

                return false;
            }


            
            if (action === 'verify') {
                window.verifyPublicUser(id);
            } else if (action === 'delete') {
                window.deletePublicUserAccount(id);
            }
            return false;
        }, true); // Capture phase for extra robustness

        // --- CUSTOM CONFIRM SYSTEM ---
        window.showCustomConfirm = (options) => {
            const modal = document.getElementById('custom-confirm-modal');
            const box = document.getElementById('confirm-box');
            const titleEl = document.getElementById('confirm-title');
            const msgEl = document.getElementById('confirm-msg');
            const iconWrap = document.getElementById('confirm-icon-wrap');
            const icon = document.getElementById('confirm-icon');
            const btnOk = document.getElementById('btn-confirm-ok');
            const btnCancel = document.getElementById('btn-confirm-cancel');

            titleEl.innerText = options.title || "Konfirmasi";
            msgEl.innerText = options.message || "Apakah Anda yakin?";
            
            // Set Color Theme
            const color = options.color || 'emerald';
            if (color === 'emerald') {
                iconWrap.className = "w-16 h-16 rounded-2xl flex items-center justify-center mb-6 mx-auto bg-emerald-100 text-emerald-600";
                icon.setAttribute('data-lucide', 'check-circle');
                btnOk.className = "py-4 bg-emerald-600 text-white rounded-2xl font-black text-[12px] uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100";
                btnOk.innerText = options.okText || "YA, VERIFIKASI";
            } else {
                iconWrap.className = "w-16 h-16 rounded-2xl flex items-center justify-center mb-6 mx-auto bg-rose-100 text-rose-600";
                icon.setAttribute('data-lucide', 'alert-triangle');
                btnOk.className = "py-4 bg-rose-600 text-white rounded-2xl font-black text-[12px] uppercase tracking-widest hover:bg-rose-700 transition-all shadow-lg shadow-rose-100";
                btnOk.innerText = options.okText || "YA, HAPUS";
            }

            modal.classList.remove('hidden');
            modal.classList.add('flex');
            setTimeout(() => box.classList.remove('scale-95'), 10);
            window.refreshIcons();

            // Clear old listeners
            const newBtnOk = btnOk.cloneNode(true);
            const newBtnCancel = btnCancel.cloneNode(true);
            btnOk.parentNode.replaceChild(newBtnOk, btnOk);
            btnCancel.parentNode.replaceChild(newBtnCancel, btnCancel);

            newBtnOk.onclick = () => {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                if (options.onConfirm) options.onConfirm();
            };
            newBtnCancel.onclick = () => {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                if (options.onCancel) options.onCancel();
            };
        };

        window.verifyPublicUser = async (id) => {

            window.showCustomConfirm({
                title: "Verifikasi Akun",
                message: "Izinkan akun ini untuk mengakses dashboard Sektor Terkait?",
                color: 'emerald',
                okText: "YA, VERIFIKASI",
                onConfirm: async () => {
                    try {

                        window.invalidateCache(); await updateDoc(doc(db, "pkm_public_users", id), { verified: true });

                        alert("Akun berhasil diverifikasi!");
                        loadPublicUserData();
                    } catch (e) { 
                        console.error("Verif Error:", e);
                        alert("Gagal verifikasi: " + e.message); 
                    }
                },

            });
        };

        window.deletePublicUserAccount = async (id) => {

            window.showCustomConfirm({
                title: "Hapus Akun",
                message: "Apakah Anda yakin ingin menghapus akun sektor ini secara permanen?",
                color: 'rose',
                okText: "YA, HAPUS",
                onConfirm: async () => {
                    try {

                        window.invalidateCache(); await deleteDoc(doc(db, "pkm_public_users", id));

                        loadPublicUserData();
                    } catch (e) { 

                        alert("Gagal menghapus: " + e.message); 
                    }
                },

            });
        };

        window.activeGallery = [];
        window.activeGalleryIndex = 0;

        window.openLightbox = (url, caption, el) => {
            const grid = el ? el.closest('.grid') : null;
            if (grid) {
                const items = Array.from(grid.querySelectorAll('[data-photo]'));
                window.activeGallery = items.map(item => ({
                    url: item.getAttribute('data-photo'),
                    caption: item.getAttribute('data-label')
                }));
                window.activeGalleryIndex = items.findIndex(item => item.getAttribute('data-photo') === url);
            } else {
                window.activeGallery = [{ url, caption }];
                window.activeGalleryIndex = 0;
            }

            const lb = document.getElementById('native-lightbox');
            updateLightboxContent();
            
            const navBtns = document.querySelectorAll('.gallery-nav-btn');
            navBtns.forEach(btn => btn.style.display = window.activeGallery.length > 1 ? 'flex' : 'none');

            lb.classList.remove('hidden');
            setTimeout(() => {
                lb.classList.remove('opacity-0');
                document.getElementById('lightbox-img').classList.remove('scale-95');
            }, 10);

            window.addEventListener('keydown', handleLightboxKey);
        };

        function updateLightboxContent() {
            const item = window.activeGallery[window.activeGalleryIndex];
            if (!item) return;

            const img = document.getElementById('lightbox-img');
            const cap = document.getElementById('lightbox-caption');
            
            img.style.opacity = '0.5';
            img.style.transform = 'scale(0.98)';
            
            setTimeout(() => {
                img.src = item.url;
                cap.textContent = item.caption || '';
                img.style.opacity = '1';
                img.style.transform = 'scale(1)';
            }, 100);
        }

        window.changeLightboxImage = (dir) => {
            if (window.activeGallery.length <= 1) return;
            window.activeGalleryIndex = (window.activeGalleryIndex + dir + window.activeGallery.length) % window.activeGallery.length;
            updateLightboxContent();
        };

        function handleLightboxKey(e) {
            if (e.key === 'ArrowRight') window.changeLightboxImage(1);
            if (e.key === 'ArrowLeft') window.changeLightboxImage(-1);
            if (e.key === 'Escape') window.closeLightbox();
        }

        window.closeLightbox = () => {
            const lb = document.getElementById('native-lightbox');
            lb.classList.add('opacity-0');
            document.getElementById('lightbox-img').classList.add('scale-95');
            setTimeout(() => {
                lb.classList.add('hidden');
                document.getElementById('lightbox-img').src = "";
            }, 300);
            window.removeEventListener('keydown', handleLightboxKey);
        };

        // --- PUBLIC DASHBOARD RENDERING LOGIC ---
        window.loadPublicDashboard = async () => {
            if (!currentUnitId) return;
            const viewContainer = document.getElementById('user-profile-view');
            viewContainer.innerHTML = '<div class="text-center py-24 bg-white rounded-[3rem] shadow-sm"><p class="animate-pulse font-bold text-slate-700">Menyusun Data Visualisasi Sektor...</p></div>';

            try {
                // 1. Fetch Target Unit & Fields
                const uSnap = await getDoc(doc(db, "pkm_units", currentUnitId));
                if (!uSnap.exists()) return;
                const unit = uSnap.data();
                
                // Visible header for etalase
                const titleEl = document.getElementById('public-unit-title');
                if (titleEl) {
                    titleEl.textContent = unit.name;
                    titleEl.title = `ID: ${currentUnitId}`; // For debugging
                }

                // 2. Fetch Custom Fields Maps (Using Aliases for Data Parity!)
                const fieldsSnap = await getDocs(query(collection(db, "customFields")));
                let targetGroupMap = {
                    "PROFIL PUSKESMAS": [],
                    "GEDUNG INDUK / UTAMA": [],
                    "GEDUNG KEDUA": [],
                    "GEDUNG KETIGA": [],
                    "GEDUNG KEEMPAT": [],
                    "UPDATE DATA PERIZINAN": [],
                    "PUSTU": []
                };

                const groupAliases = {
                    "PROFIL PUSKESMAS": ["PROFIL PUSKESMAS", "PUSKESMAS", "PROFIL"],
                    "GEDUNG INDUK / UTAMA": ["GEDUNG INDUK / UTAMA", "GEDUNG UTAMA", "GEDUNG INDUK"],
                    "GEDUNG KEDUA": ["GEDUNG KEDUA", "GEDUNG 2"],
                    "GEDUNG KETIGA": ["GEDUNG KETIGA", "GEDUNG 3"],
                    "GEDUNG KEEMPAT": ["GEDUNG KEEMPAT", "GEDUNG 4"],
                    "UPDATE DATA PERIZINAN": ["UPDATE DATA PERIZINAN", "PERIZINAN"],
                    "PUSTU": ["PUSTU"]
                };

                fieldsSnap.forEach(fDoc => {
                    const f = fDoc.data();
                    const groupKey = f.targetGroup ? f.targetGroup.trim().toUpperCase() : "";
                    
                    // Check aliases
                    for (const [canonical, aliases] of Object.entries(groupAliases)) {
                        if (aliases.includes(groupKey)) {
                            targetGroupMap[canonical].push({ id: fDoc.id, ...f });
                            break;
                        }
                    }
                });

                // --- AUTO-REPAIR VISIBILITY FLAGS (BIDIRECTIONAL) ---
                const repairNeeded = {};
                const checkG2 = window.hasDataInGroup(targetGroupMap["GEDUNG KEDUA"], unit);
                const checkG3 = window.hasDataInGroup(targetGroupMap["GEDUNG KETIGA"], unit);
                const checkG4 = window.hasDataInGroup(targetGroupMap["GEDUNG KEEMPAT"], unit);

                if (checkG2 !== !!unit.has_gedung2) repairNeeded.has_gedung2 = checkG2;
                if (checkG3 !== !!unit.has_gedung3) repairNeeded.has_gedung3 = checkG3;
                if (checkG4 !== !!unit.has_gedung4) repairNeeded.has_gedung4 = checkG4;

                if (Object.keys(repairNeeded).length > 0) {
                    window.invalidateCache(); await updateDoc(doc(db, "pkm_units", currentUnitId), { ...repairNeeded, updated_at: new Date() });
                    Object.assign(unit, repairNeeded);
                }
                // Sort by order 
                Object.keys(targetGroupMap).forEach(key => {
                    targetGroupMap[key].sort((a, b) => (a.order || 99) - (b.order || 99));
                });

                // ADMIN CONTROL: Check if we show the switcher (Now in Top Nav)
                const adminSwitcher = document.getElementById('admin-etalase-switcher');
                const adminSelect = document.getElementById('admin-unit-select-input');
                if (currentRole === 'admin' && adminSwitcher && adminSelect) {
                    adminSwitcher.style.display = 'flex'; // Use flex to show
                    adminSwitcher.classList.remove('hidden');
                    
                    // Fetch all units for dropdown if not already populated
                    if (adminSelect.options.length <= 1) {
                        const uQ = query(collection(db, "pkm_units"), where("type", "==", "PUSKESMAS"));
                        const uSnap = await getDocs(uQ);
                        let unitsList = [];
                        uSnap.forEach(d => unitsList.push({ id: d.id, name: d.data().name }));
                        unitsList.sort((a, b) => a.name.localeCompare(b.name));
                        
                        unitsList.forEach(u => {
                            const opt = document.createElement('option');
                            opt.value = u.id;
                            opt.textContent = u.name;
                            adminSelect.appendChild(opt);
                        });
                    }
                    adminSelect.value = currentUnitId;
                } else if (adminSwitcher) {
                    adminSwitcher.classList.add('hidden');
                }

                // 3. Pure HTML Builder Function based on UI Spec
                const renderGroup = (title, iconClass, fieldsArray, dataObject) => {
                    // Strictly ID-based Deduplication
                    const dedupedMap = new Map();
                    fieldsArray.forEach(f => {
                        // We use the ID as the unique key to avoid label-renaming issues
                        const val = dataObject[f.id];
                        const hasData = val !== undefined && val !== null && String(val).trim() !== '' && String(val).trim() !== '-' && String(val).trim() !== '.';

                        // If multiple field IDs point to same label, we show the one with data
                        // But since we are migrating to IDs, we should just follow IDs correctly
                        if (!dedupedMap.has(f.id)) {
                            dedupedMap.set(f.id, f);
                        }
                    });
                    const finalFields = Array.from(dedupedMap.values()).sort((a,b) => (a.order||0)-(b.order||0));

                    let html = `<div class="pro-card overflow-hidden mb-2 animate-fadeIn border-rose-100/30">
                    <div class="p-3 px-6 border-b border-rose-50 flex items-center gap-4 bg-rose-50/10">
                        <div class="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 border border-rose-100 shadow-sm"><i data-lucide="${iconClass}" size="14"></i></div>
                        <h3 class="text-sm font-black text-slate-800 tracking-tight uppercase">${title}</h3>
                    </div>
                    <div class="p-4 px-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-1.5">`;

                    let photosHTML = ``;
                    let hasData = false;

                    finalFields.forEach(f => {
                        const rawVal = dataObject[f.id];
                        if (rawVal === undefined || rawVal === null) return;
                        const sVal = String(rawVal).trim();
                        
                        // Harden check inside renderer
                        if (sVal === '' || sVal === '-' || sVal === '.' || sVal === '0' || sVal.toLowerCase() === 'null') return;
                        hasData = true;

                        if (f.type === 'file') {
                            // ULTRA-STRICT CHECK: Must contain http to be considered a valid image link
                            if (!rawVal || typeof rawVal !== 'string' || !rawVal.toLowerCase().includes('http')) return;

                            const finalPhotoUrl = window.convertGDriveLink(rawVal);
                            // Avoid rendering if link conversion failed or doesn't look like a URL
                            if (!finalPhotoUrl || !finalPhotoUrl.startsWith('http')) return;

                            photosHTML += `
                        <div class="relative group cursor-zoom-in aspect-[4/3] bg-slate-100 rounded-2xl overflow-hidden border border-slate-200 shadow-sm transition-all duration-300 hover:shadow-xl hover:-translate-y-1" 
                             data-photo="${finalPhotoUrl}" data-label="${f.label}"
                             onclick="openLightbox('${finalPhotoUrl}', '${f.label}', this)">
                            <img src="${window.optimizeCloudinaryUrl(finalPhotoUrl, 400)}" class="w-full h-full object-cover group-hover:scale-110 transition-all duration-700" loading="lazy">
                            <div class="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent opacity-60 group-hover:opacity-40 transition-opacity"></div>
                            <div class="absolute inset-x-0 bottom-0 p-4 transform translate-y-2 group-hover:translate-y-0 transition-transform">
                                <p class="text-[10px] text-emerald-400 font-black uppercase tracking-[0.2em] mb-0.5">Visualisasi</p>
                                <p class="text-[10px] text-white font-bold truncate">${f.label}</p>
                            </div>
                        </div>`;
                        } else {
                            let displayValue = window.formatDateID(rawVal);
                            if (typeof rawVal === 'string' && rawVal.includes('http')) {
                                displayValue = `<a href="${rawVal}" target="_blank" class="text-rose-600 hover:text-rose-700 font-bold underline flex items-center gap-1 italic">Tinjau Lampiran <i data-lucide="external-link" size="10"></i></a>`;
                            }

                            html += `
                        <div class="space-y-0 p-1 px-2 rounded-lg hover:bg-rose-50/30 transition-all border border-transparent hover:border-rose-100/50">
                            <p class="text-[11px] font-black uppercase tracking-widest text-slate-500/80">${f.label}</p>
                            <p class="text-xs font-bold text-slate-700 leading-tight">${displayValue}</p>
                        </div>`;
                        }
                    });

                    html += `</div>`;
                    if (photosHTML) {
                        html += `<div class="p-4 px-6 bg-slate-50/40 border-t border-slate-100">
                        <div class="flex items-center justify-between mb-3">
                            <div class="flex items-center gap-3">
                                <div class="w-1.5 h-4 bg-emerald-500 rounded-full shadow-sm shadow-emerald-200"></div>
                                <h4 class="text-[10px] font-black text-slate-900 uppercase tracking-widest">Galeri Dokumentasi</h4>
                            </div>
                            <span class="text-[11px] font-bold text-slate-500">KLIK FOTO</span>
                        </div>
                        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">${photosHTML}</div>
                    </div>`;
                    }
                    html += `</div>`;
                    return hasData ? html : ''; // [FIXED] Removed duplicate return
                };


                let pustus = [];
                if (unit.has_pustu) {
                    const pSnap = await getDocs(query(collection(db, "dataInputPustu"), where("parentIndukId", "==", currentUnitId)));
                    pSnap.forEach(d => pustus.push({ id: d.id, ...d.data() }));
                }

                // Adjust ActionBar with Hybrid Navigation (Buttons + Dropdown)
                const actionBar = document.getElementById('public-action-bar');
                let actionHtml = '';

                // 1. Puskesmas Button
                actionHtml += `<button id="btn-nav-induk" onclick="renderPublicSubView('induk')" class="nav-unit-btn px-2.5 py-0.5 rounded-lg font-black text-[11px] transition-all shadow-sm uppercase tracking-wider shrink-0">
                TAMPILKAN PUSKESMAS
            </button>`;

                // 2. Puskesmas Pembantu (Pustu) Navigation
                if (pustus.length === 1) {
                    const p = pustus[0];
                    const pNameRaw = p.pustuId || 'Puskesmas Pembantu';
                    const pNameClean = pNameRaw.replace(/pustu/gi, '').trim().toUpperCase();
                    actionHtml += `<button id="btn-nav-${p.id}" onclick="renderPublicSubView('${p.id}')" class="nav-unit-btn px-2.5 py-0.5 rounded-lg font-black text-[11px] transition-all shadow-sm uppercase tracking-wider shrink-0">
                    ${pNameClean}
                </button>`;
                } else if (pustus.length > 1) {
                    actionHtml += `<div class="relative shrink-0">
                    <select id="public-pustu-dropdown" onchange="renderPublicSubView(this.value)" class="nav-unit-btn px-2.5 py-0.5 rounded-lg border-dashed border border-emerald-200 font-black text-[11px] transition-all shadow-sm uppercase tracking-wider outline-none cursor-pointer pr-8">
                        <option value="" disabled selected>Pilih Pustu...</option>`;
                    pustus.forEach((pData) => {
                        const pNameRaw = pData.pustuId || 'Unit Pustu';
                        const pNameClean = pNameRaw.replace(/pustu/gi, '').trim().toUpperCase();
                        actionHtml += `<option value="${pData.id}">${pNameClean}</option>`;
                    });
                    actionHtml += `</select>
                </div>`;
                }

                if (currentRole === 'sub_admin') {
                    actionHtml += `<button type="button" class="px-2.5 py-0.5 rounded-lg bg-slate-800 text-white font-black text-[11px] hover:-translate-y-0.5 transition-all shadow-lg shadow-slate-200 shrink-0 uppercase" onclick="window.switchView('subadmin')">EDIT</button>`;
                    actionHtml += `<button id="btn-download-laporan-puskesmas" type="button" class="px-2.5 py-0.5 rounded-lg bg-rose-600 text-white font-black text-[11px] hover:-translate-y-0.5 transition-all shadow-lg shadow-rose-200 shrink-0 uppercase" onclick="window.openDownloadLaporanForCurrentUnit()">DOWNLOAD</button>`;
                }
                actionHtml += `<button type="button" class="px-2.5 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-800 font-black text-[11px] hover:bg-red-50 hover:text-red-500 transition-all shadow-sm shrink-0 uppercase" onclick="logout()">KELUAR</button>`;
                actionBar.innerHTML = actionHtml;

                // Define Sub-Engine Rendering Logic
                window.renderPublicSubView = (targetId) => {
                    localStorage.setItem('active_public_subview', targetId); // PERSISTENCE
                    let finalHTML = '';

                    // Update Button Color Logic (Tua/Pudar)
                    const allNavBtns = document.querySelectorAll('.nav-unit-btn');
                    allNavBtns.forEach(btn => {
                        btn.className = "nav-unit-btn px-2.5 py-0.5 rounded-lg font-black text-[11px] transition-all shadow-sm uppercase tracking-wider bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-100 shrink-0";
                    });

                    if (targetId === 'induk') {
                        const btnInduk = document.getElementById('btn-nav-induk');
                        if (btnInduk) btnInduk.className = "nav-unit-btn px-2.5 py-0.5 rounded-lg font-black text-[11px] transition-all shadow-sm uppercase tracking-wider bg-emerald-600 text-white shadow-emerald-200 ring-2 ring-emerald-600 ring-offset-2 shrink-0";

                        document.getElementById('public-unit-title').textContent = unit.name;
                        finalHTML += renderGroup("Profil Utama Puskesmas", "activity", targetGroupMap["PROFIL PUSKESMAS"], unit);
                        finalHTML += renderGroup("Data Perizinan & Legalitas", "file-check", targetGroupMap["UPDATE DATA PERIZINAN"], unit);
                        finalHTML += renderGroup("Gedung Induk / Utama", "building-2", targetGroupMap["GEDUNG INDUK / UTAMA"], unit);

                        // Helper to find building name from custom fields
                        const findBgnName = (fields, data, fallback) => {
                            const field = fields.find(f => f.label.toLowerCase().includes("nama gedung"));
                            if (field && data[field.id]) {
                                const val = String(data[field.id]).trim();
                                if (val && val !== "-" && val !== ".") return "Gedung " + val;
                            }
                            return fallback;
                        };

                        if (unit.has_gedung2) {
                            const g2Title = findBgnName(targetGroupMap["GEDUNG KEDUA"], unit, "Gedung Tambahan: Ke-2");
                            finalHTML += renderGroup(g2Title, "building", targetGroupMap["GEDUNG KEDUA"], unit);
                        }
                        if (unit.has_gedung3) {
                            const g3Title = findBgnName(targetGroupMap["GEDUNG KETIGA"], unit, "Gedung Tambahan: Ke-3");
                            finalHTML += renderGroup(g3Title, "building", targetGroupMap["GEDUNG KETIGA"], unit);
                        }
                        if (unit.has_gedung4) {
                            const g4Title = findBgnName(targetGroupMap["GEDUNG KEEMPAT"], unit, "Gedung Tambahan: Ke-4");
                            finalHTML += renderGroup(g4Title, "building", targetGroupMap["GEDUNG KEEMPAT"], unit);
                        }
                    } else {
                        const pData = pustus.find(p => p.id === targetId);
                        if (pData) {
                            const activeBtn = document.getElementById('btn-nav-' + targetId) || document.getElementById('public-pustu-dropdown');
                            if (activeBtn) activeBtn.className = "nav-unit-btn px-2.5 py-0.5 rounded-lg font-black text-[11px] transition-all shadow-sm uppercase tracking-wider bg-emerald-600 text-white shadow-emerald-200 ring-2 ring-emerald-600 ring-offset-2 shrink-0";

                            let pTitle = pData.pustuId || `Puskesmas Pembantu`;
                            // Clean 'Pustu' word if we're adding 'Puskesmas Pembantu' to avoid "Puskesmas Pembantu Pustu ..."
                            let cleanName = pTitle.replace(/pustu/gi, '').trim();

                            if (!cleanName.toLowerCase().includes("puskesmas")) {
                                document.getElementById('public-unit-title').textContent = "Puskesmas Pembantu " + cleanName;
                            } else {
                                document.getElementById('public-unit-title').textContent = cleanName;
                            }

                            finalHTML += renderGroup("Data Digital " + cleanName, "map-pin", targetGroupMap["PUSTU"], pData.nilaiField || {});
                        }
                    }

                    viewContainer.innerHTML = finalHTML || `
                    <div class="text-center py-24 bg-emerald-50 rounded-[3rem] shadow-sm border border-emerald-100/50 flex flex-col items-center justify-center animate-fadeIn">
                        <div class="w-20 h-20 bg-white rounded-full shadow-sm flex items-center justify-center text-emerald-500 mb-6 border border-emerald-100">
                            <i data-lucide="info" size="36"></i>
                        </div>
                        <h3 class="text-xl font-black text-slate-800 mb-2">Data Belum Tersedia</h3>
                        <p class="font-bold text-slate-800 max-w-md mx-auto">Belum ada rincian data untuk unit ini. Silakan hubungi petugas terkait untuk pembaruan informasi.</p>
                    </div>
                `;
                    window.refreshIcons();
                };

                // Trigger restoration of last view or default to induk
                const savedPublicSub = localStorage.getItem('active_public_subview') || 'induk';
                window.renderPublicSubView(savedPublicSub);

            } catch (e) {
                console.error("loadPublicDashboard Error:", e);
                const viewContainer = document.getElementById('user-profile-view');
                if (viewContainer) viewContainer.innerHTML = `<div class="text-center py-24 bg-red-50 text-red-500 rounded-[3rem] font-bold shadow-sm"><i data-lucide="alert-triangle" class="mx-auto mb-4 scale-150"></i><p>Gagal memuat visualisasi publik: ${e.message}</p></div>`;
                window.refreshIcons();
            }
        };

        // --- SUB-ADMIN LOGIC ---
        window.loadSubAdminData = async () => {
            if (!currentUnitId) return;
            const uSnap = await getDoc(doc(db, "pkm_units", currentUnitId));
            if (uSnap.exists()) {
                const u = uSnap.data();
                window.currentUnitData = u; // Global cache for field rendering
                const elTitle = document.getElementById('subadmin-unit-name-sidebar'); if (elTitle) elTitle.textContent = u.name;
                const roNama = document.getElementById('ro-nama'); if (roNama) roNama.value = u.name || '';
                const roKode = document.getElementById('ro-kode'); if (roKode) roKode.value = u.kode_pkm || '';
                const roWilayah = document.getElementById('ro-wilayah'); if (roWilayah) roWilayah.value = u.wilayah || '';
                const roKecamatan = document.getElementById('ro-kecamatan'); if (roKecamatan) roKecamatan.value = u.kecamatan || '';
                const inPass = document.getElementById('in-new-password'); if (inPass) inPass.value = u.password || '';

                // 1. Populate dedicated Work Area box
                const wilkerBox = document.getElementById('box-wilayah-kerja-statis');
                const wilkerList = document.getElementById('subadmin-wilker-list');
                const villages = u.wilayah_desa || [];
                
                if (wilkerBox && wilkerList) {
                    if (villages.length > 0) {
                        wilkerBox.classList.remove('hidden');
                        wilkerList.innerHTML = villages.map(v => `
                            <span class="px-2.5 py-1 bg-white text-emerald-700 text-[10px] font-black rounded-lg border border-emerald-100 shadow-sm transition-all hover:-translate-y-0.5">${v}</span>
                        `).join('');
                    } else {
                        wilkerBox.classList.add('hidden');
                    }
                }

                // Render Pkm Induk & Gedung Fields
                await renderIndukDynamicFields(u);

                // Pustu & Gedung ownership state (Strict Boolean)
                setHasPustu(u.has_pustu || false, false);
                toggleNextBuilding('gedung2', (u.has_gedung2 === true || u.has_gedung2 === 'true'), false);
                toggleNextBuilding('gedung3', (u.has_gedung3 === true || u.has_gedung3 === 'true'), false);
                toggleNextBuilding('gedung4', (u.has_gedung4 === true || u.has_gedung4 === 'true'), false);
            }
        };

        window.toggleNextBuilding = async (buildingId, val, save = true) => {
            const yesBtn = document.getElementById(`has-${buildingId.replace('gedung', 'g')}-yes`);
            const noBtn = document.getElementById(`has-${buildingId.replace('gedung', 'g')}-no`);
            const tabBtn = document.getElementById(`tab-${buildingId}`);

            if (yesBtn) {
                yesBtn.className = val ? "px-4 py-1.5 rounded-lg text-xs font-black bg-emerald-600 text-white shadow-lg" : "px-4 py-1.5 rounded-lg text-xs font-bold text-slate-700 hover:text-emerald-600 focus:bg-emerald-600 focus:text-white";
            }
            if (noBtn) {
                noBtn.className = !val ? "px-4 py-1.5 rounded-lg text-xs font-black bg-red-500 text-white shadow-lg" : "px-4 py-1.5 rounded-lg text-xs font-bold text-slate-700 hover:text-red-600 focus:bg-red-50 focus:text-red-600";
            }

            if (tabBtn) {
                if (val) tabBtn.classList.remove('hidden');
                else tabBtn.classList.add('hidden');
            }

            if (save && currentUnitId) {
                window.invalidateCache(); await updateDoc(doc(db, "pkm_units", currentUnitId), { [`has_${buildingId}`]: val });
            }
        };

        async function renderIndukDynamicFields(unitData) {
            const mappings = [
                { groups: ["PROFIL PUSKESMAS", "PUSKESMAS", "PROFIL"], container: "pkm-extra-fields-profil" },
                { groups: ["GEDUNG INDUK / UTAMA", "GEDUNG UTAMA", "GEDUNG INDUK"], container: "pkm-extra-fields-gedung1" },
                { groups: ["GEDUNG KEDUA", "GEDUNG 2"], container: "pkm-extra-fields-gedung2" },
                { groups: ["GEDUNG KETIGA", "GEDUNG 3"], container: "pkm-extra-fields-gedung3" },
                { groups: ["GEDUNG KEEMPAT", "GEDUNG 4"], container: "pkm-extra-fields-gedung4" },
                { groups: ["UPDATE DATA PERIZINAN", "PERIZINAN"], container: "pkm-extra-fields-perizinan" },
                { groups: ["Pemeliharaan Bangunan (dana BLUD)", "PEMELIHARAAN"], container: "pkm-extra-fields-pemeliharaan" },
                { groups: ["Pekerjaan Konstruksi Bersumber TJSL", "TJSL"], container: "pkm-extra-fields-tjsl" },
                { groups: ["USULAN / PENGAJUAN PROPOSAL REVITALISASI/REHABILITASI GEDUNG", "USULAN"], container: "pkm-extra-fields-usulan" }
            ];

            try {
                const snap = await cachedGetDocs(collection(db, "customFields"), "customFields");
                const allFields = [];
                snap.forEach(d => allFields.push({ id: d.id, ...d.data() }));

                for (const map of mappings) {
                    const parent = document.getElementById(map.container);
                    if (!parent) continue;
                    parent.innerHTML = '';

                    const targetKeys = map.groups.map(g => g.trim().toUpperCase());
                    let filteredFields = allFields.filter(f => {
                        const label = (f.label || '').toLowerCase();
                        
                        // Logic to skip village mapping fields (handled by static box)
                        if (map.container === 'pkm-extra-fields-profil' && (label === 'wilayah kerja' || label === 'desa wilayah kerja')) return false;
                        
                        // Logic to move specific document fields to Perizinan section
                        const isSpecDoc = label.includes('dokumen lingkungan') || label.includes('izin lingkungan') || label.includes('dokumen pbg') || label.includes('dokumen slf');
                        if (isSpecDoc) {
                            if (map.container === 'pkm-extra-fields-perizinan') return true;
                            if (map.container === 'pkm-extra-fields-profil') return false;
                        }

                        const g = (f.targetGroup || "").trim().toUpperCase();
                        return targetKeys.includes(g);
                    });

                    // COLLAPSE DUPLICATES: If multiple fields have the same label, keep the one with data
                    const dedupedMap = new Map();
                    filteredFields.forEach(f => {
                        const labelKey = f.label.replace(/\(.*\)/g, '').trim().toLowerCase(); // Fuzzier matching to catch Variants
                        const existing = dedupedMap.get(labelKey);
                        const hasData = unitData[f.id] && unitData[f.id] !== "-" && unitData[f.id] !== "." && unitData[f.id] !== "0";

                        if (!existing) {
                            dedupedMap.set(labelKey, f);
                        } else {
                            const existingHasData = unitData[existing.id] && unitData[existing.id] !== "-" && unitData[existing.id] !== "." && unitData[existing.id] !== "0";
                            // Prioritize the one with data
                            if (!existingHasData && hasData) {
                                dedupedMap.set(labelKey, f);
                            }
                        }
                    });
                    
                    filteredFields = Array.from(dedupedMap.values());
                    filteredFields.sort((a, b) => (a.order || 0) - (b.order || 0));

                    filteredFields.forEach(f => {
                        const val = unitData[f.id] || '';
                        parent.appendChild(createFieldInput(f, f.id, val, 'pkm-dynamic-input'));
                    });

                    if (!window.pkmGroupsCache) window.pkmGroupsCache = {};
                    window.pkmGroupsCache[map.groups[0]] = filteredFields;
                }
            } catch (e) {
                console.error("renderIndukDynamicFields Error:", e);
            }
        }

        window.removeFieldPhoto = (fId, className) => {
            const hidden = document.getElementById(`hidden-${fId}-${className}`);
            const preview = document.getElementById(`preview-${fId}-${className}`);
            const fileInp = document.getElementById(`file-${fId}-${className}`);
            
            if (hidden) hidden.value = "";
            if (fileInp) fileInp.classList.remove('hidden');
            if (preview) {
                preview.style.opacity = '0';
                setTimeout(() => preview.remove(), 200);
            }
        };

        function createFieldInput(f, fieldId, value, className) {
            const wrap = document.createElement('div');
            wrap.className = f.type === 'textarea' ? "space-y-1 md:col-span-2" : "space-y-1";
            const label = `<label class="text-[10px] font-black uppercase text-slate-700 tracking-widest px-1">${f.label} ${f.required ? '<span class="text-red-500">*</span>' : ''}</label>`;

            const labelLower = f.label.trim().toLowerCase();
            const isWilayahKerja = labelLower === 'wilayah kerja' || labelLower === 'desa wilayah kerja';
            const masterVillages = (window.currentUnitData && window.currentUnitData.wilayah_desa) ? window.currentUnitData.wilayah_desa : [];

            let inputHtml = '';
            
            // SPECIAL LOGIC: Pustu Village Selection
            if (isWilayahKerja && f.targetGroup === 'PUSTU' && masterVillages.length > 0) {
                const selectedValues = value ? value.split(',').map(v => v.trim()) : [];
                inputHtml = `
                    <div class="space-y-1">
                        <div id="cb-group-${fieldId}-${className}" class="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-0.5 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                            ${masterVillages.map(opt => {
                                const isChecked = selectedValues.includes(opt) ? 'checked' : '';
                                return `
                                    <label class="flex items-center gap-2 cursor-pointer p-0.5 px-2 rounded-lg hover:bg-emerald-50 transition-all border border-transparent hover:border-emerald-100">
                                        <input type="checkbox" value="${opt}" ${isChecked} onchange="window.syncCheckboxGroup('${fieldId}', '${className}')" class="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500">
                                        <span class="text-[10px] font-bold text-slate-700">${opt}</span>
                                    </label>
                                `;
                            }).join('')}
                        </div>
                        <input type="hidden" id="input-${fieldId}-${className}" data-field-id="${fieldId}" data-required="${f.required}" data-label="${f.label}" class="${className}" value="${value || ''}">
                    </div>
                `;
            } 
            
            if (!inputHtml) {
                if (f.type === 'dropdown') {
                    const options = [...(f.options || [])];
                    if (value && value !== "-- Pilih --" && !options.includes(value)) {
                        options.push(value);
                    }
                    inputHtml = `<select data-field-id="${fieldId}" data-required="${f.required}" data-label="${f.label}" class="${className} w-full px-3 py-1.5 rounded-xl bg-white border border-slate-200 h-8 outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-[12px] appearance-none shadow-sm transition-all focus:border-emerald-500">
                        <option value="">-- Pilih --</option>
                        ${options.map(o => `<option value="${o}" ${o === value ? 'selected' : ''}>${o}</option>`).join('')}
                    </select>`;
                } else if (f.type === 'checkbox') {
                    const options = f.options || [];
                    const selectedValues = value ? value.split(',').map(v => v.trim()) : [];
                    const checkboxItems = options.map(opt => {
                        const isChecked = selectedValues.includes(opt) ? 'checked' : '';
                        return `
                            <label class="flex items-center gap-2 cursor-pointer bg-slate-50/50 p-2 rounded-xl border border-slate-100 hover:bg-emerald-50 transition-all">
                                <input type="checkbox" value="${opt}" ${isChecked} onchange="window.syncCheckboxGroup('${fieldId}', '${className}')" class="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 transition-all">
                                <span class="text-[11px] font-bold text-slate-700">${opt}</span>
                            </label>
                        `;
                    }).join('');

                    inputHtml = `
                        <div class="space-y-2">
                            <div id="cb-group-${fieldId}-${className}" class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                ${checkboxItems}
                            </div>
                            <input type="hidden" id="input-${fieldId}-${className}" data-field-id="${fieldId}" data-required="${f.required}" data-label="${f.label}" class="${className}" value="${value || ''}">
                        </div>
                    `;
                } else if (f.type === 'textarea') {
                    const isSpecial = f.label.toLowerCase().includes('alamat') || f.label.toLowerCase().includes('desa');
                    const hClass = isSpecial ? 'h-10' : 'h-20';
                    inputHtml = `<textarea data-field-id="${fieldId}" data-required="${f.required}" data-label="${f.label}" class="${className} w-full p-3 rounded-xl bg-white border border-slate-200 ${hClass} outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-[12px] shadow-sm transition-all focus:border-emerald-500 resize-none">${value}</textarea>`;
                } else if (f.type === 'file') {
                    const hasVal = value && (String(value).startsWith('http') || String(value).includes('drive.google.com'));
                    const thumbUrl = hasVal ? window.convertGDriveLink(value) : '';
                    inputHtml = `
                        <div id="wrapper-${fieldId}-${className}" class="space-y-1.5">
                            ${hasVal ? `
                            <div id="preview-${fieldId}-${className}" class="relative w-12 h-12 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 shadow-sm transition-all duration-200 hover:ring-2 hover:ring-emerald-500/30">
                                <img src="${thumbUrl}" class="w-full h-full object-cover">
                                <button type="button" onclick="window.removeFieldPhoto('${fieldId}', '${className}')" class="absolute top-0 right-0 w-4 h-4 bg-rose-500 text-white flex items-center justify-center shadow-md hover:bg-rose-600 transition-all border-bl border-white">
                                    <i data-lucide="x" style="width:10px;height:10px;"></i>
                                </button>
                            </div>
                            ` : ''}
                            <input type="file" id="file-${fieldId}-${className}" accept=".jpg,.jpeg,.png" class="${hasVal ? 'hidden' : ''} file-upload-input w-full p-2 rounded-xl bg-white border border-slate-200 text-[10px] font-bold file:mr-3 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-[11px] file:font-black file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 transition-all">
                            <input type="hidden" id="hidden-${fieldId}-${className}" data-field-id="${fieldId}" data-required="${f.required}" data-label="${f.label}" class="${className}" value="${value}">
                        </div>`;
                } else {
                    inputHtml = `<input type="${f.type}" data-field-id="${fieldId}" data-required="${f.required}" data-label="${f.label}" class="${className} w-full px-3 py-1.5 rounded-xl h-8 bg-white border border-slate-200 outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-[12px] shadow-sm transition-all focus:border-emerald-500" value="${value}">`;
                }
            }
            wrap.innerHTML = label + inputHtml;
            return wrap;
        }

        window.syncCheckboxGroup = (fieldId, className) => {
            const container = document.getElementById(`cb-group-${fieldId}-${className}`);
            const hidden = document.getElementById(`input-${fieldId}-${className}`);
            if (!container || !hidden) return;
            const checked = Array.from(container.querySelectorAll('input[type="checkbox"]:checked')).map(cb => cb.value);
            hidden.value = checked.join(', ');
        };

        // UPDATE PASSWORD BY SUB-ADMIN
        window.changeSubAdminPassword = async () => {
            const newPass = document.getElementById('in-new-password').value.trim();
            if (!newPass) return alert("Password tidak boleh kosong!");
            if (!(await window.showConfirm("Yakin ingin mengubah password login Puskesmas Anda?"))) return;

            try {
                window.invalidateCache(); await updateDoc(doc(db, "pkm_units", currentUnitId), { password: newPass });
                alert("BERHASIL! Password telah diperbarui dan otomatis tersinkron ke Master Admin.");
                window.loadSubAdminData();
            } catch (e) {
                alert("Gagal memperbarui password: " + e.message);
            }
        };

        // PUSTU SYSTEM (Multi-Entry)
        let pkmPustuList = []; // Known Pustu names for this Induk
        window.setHasPustu = async (val, save = true) => {
            const yesBtn = document.getElementById('has-pustu-yes');
            const noBtn = document.getElementById('has-pustu-no');
            const tabBtn = document.getElementById('tab-pustu');
            const manager = document.getElementById('pustu-manager-area');

            if (yesBtn) {
                yesBtn.className = val ? "px-4 py-1.5 rounded-lg text-xs font-black bg-emerald-600 text-white shadow-lg" : "px-4 py-1.5 rounded-lg text-xs font-bold text-slate-700 hover:text-emerald-600 focus:bg-emerald-600 focus:text-white transition-all";
            }
            if (noBtn) {
                noBtn.className = !val ? "px-4 py-1.5 rounded-lg text-xs font-black bg-red-500 text-white shadow-lg" : "px-4 py-1.5 rounded-lg text-xs font-bold text-slate-700 hover:text-red-600 focus:bg-red-50 focus:text-red-600 transition-all";
            }

            if (tabBtn) {
                tabBtn.classList.toggle('hidden', !val);
            }

            if (manager) {
                manager.classList.toggle('hidden', !val);
            }
            if (val) {
                await fetchPustuMaster();
                loadPustuEntries();
            }

            if (save && currentUnitId) { window.invalidateCache(); await updateDoc(doc(db, "pkm_units", currentUnitId), { has_pustu: val }); }
        };

        const GLOBAL_PUSTU_LIST = [
            "Pustu Pangradin", "Pustu Mear", "Pustu Citatah", "Pustu Neglasari", "Pustu Koleang", "Pustu Banyuresmi",
            "Pustu Tegalega", "Pustu Argapura", "Pustu Sukamaju", "Pustu Pasirmadang", "Pustu Cileuksa", "Pustu Kiarasari",
            "Pustu Cisarua", "Pustu Jagabita", "Pustu Jagabaya", "Pustu Gintungcilejet", "Pustu Pingku", "Pustu Cikuda",
            "Pustu Gorowong", "Pustu Batok", "Pustu Ciomas", "Pustu Kampungbaru", "Pustu Hambaro", "Pustu Sukaluyu",
            "Pustu Malasari", "Pustu Karehkel", "Pustu Pabangbon", "Pustu Kalong I", "Pustu Wangunjaya", "Pustu Rabak",
            "Pustu Cibodas", "Pustu Mekarjaya", "Pustu Kertajaya", "Pustu Parigi/Mekarsari", "Pustu Cibatok I", "Pustu Cibatok II",
            "Pustu Pamijahan", "Pustu Cibitungwetan", "Pustu Cibunian", "Pustu Sindangreret", "Pustu Ciasihan", "Pustu Ciampeailir",
            "Pustu Cihideungilir", "Pustu Tapos I", "Pustu Gn. Malang", "Pustu Pagelaran", "Pustu Paspampres", "Pustu Pasireurih",
            "Pustu Sukaresmi", "Pustu Sukawening", "Pustu Petir", "Pustu Cikarawang", "Pustu Cibeureum", "Pustu Citeko",
            "Pustu Cilember", "Pustu Cipayung", "Pustu Sukakarya", "Pustu Banjarwaru", "Pustu Bojongmurni", "Pustu Cimande",
            "Pustu Pasirbuncir", "Pustu Tugujaya", "Pustu Lengis", "Pustu Pabuaran", "Pustu Tegal", "Pustu Candali",
            "Pustu Waru", "Pustu Kuripan", "Pustu Padurenan", "Pustu Curug", "Pustu Cikuya", "Pustu Rawapanjang",
            "Pustu Waringinjaya", "Pustu Citayam", "Pustu Cibinong", "Pustu Ciriung", "Pustu Tengah", "Pustu Pondokrajeg",
            "Pustu Harapanjaya", "Pustu Sukahati", "Pustu Nanggewer", "Pustu Pasirjambu", "Pustu Cadasngampa", "Pustu Cibanon",
            "Pustu Gununggeulis", "Pustu Tarikolot", "Pustu Bojongkoneng", "Pustu Bojongkulur", "Pustu Pasirangin", "Pustu Mampir",
            "Pustu Lulut", "Pustu Nambo", "Pustu Ligarmukti", "Pustu Wargajaya", "Pustu Sukawangi", "Pustu Sukajadi",
            "Pustu Cikutamahi", "Pustu Pasirtanjung", "Pustu Sukarasa"
        ];

        async function fetchPustuMaster() {
            // We now bypass the DB and use the static array provided list
            pkmPustuList = GLOBAL_PUSTU_LIST.sort();
        }

        async function loadPustuEntries() {
            const parent = document.getElementById('pustu-list');
            parent.innerHTML = '';

            const q = query(collection(db, "dataInputPustu"), where("parentIndukId", "==", currentUnitId));
            const snap = await getDocs(q);

            if (snap.empty) {
                parent.innerHTML = '<p id="empty-pustu-placeholder" class="col-span-full border border-dashed border-slate-200 p-8 rounded-2xl text-center text-xs font-bold text-slate-700">Belum ada data Pustu. Klik + TAMBAH PUSTU untuk memulai.</p>';
            }

            let idx = 1;
            snap.forEach(d => {
                createPustuCard(d.id, d.data(), idx);
                idx++;
            });
            window.refreshIcons();
        }

        window.addNewPustu = async () => {

            const parent = document.getElementById('pustu-list');
            const newEntry = {
                pustuId: '',
                nilaiField: {},
                parentIndukId: currentUnitId,
                lastUpdate: new Date()
            };
            const docRef = window.invalidateCache(); await addDoc(collection(db, "dataInputPustu"), newEntry);
            await loadPustuEntries();
        };

        async function createPustuCard(id, data, index = 1) {
            const parent = document.getElementById('pustu-list');
            const empty = document.getElementById('empty-pustu-placeholder');
            if (empty) empty.remove();

            let options = pkmPustuList.map(name => `<option value="${name}"></option>`).join('');
            let pustuNameVal = data.pustuId || '';
            let isDataFilled = Object.keys(data.nilaiField || {}).length > 0;
            let displayFields = (pustuNameVal && isDataFilled) ? 'block' : 'none';

            const card = document.createElement('div');
            card.id = "pustu-card-" + id;
            card.className = "pustu-entry-group space-y-3 animate-fadeIn col-span-full mb-8 last:mb-0";

            // Box 1 (Selector)
            card.innerHTML = `
            <div class="bg-gradient-to-r from-orange-600 to-rose-600 p-4 rounded-2xl border border-orange-400/20 shadow-lg shadow-orange-900/10 transition-all hover:shadow-orange-900/20">
                <div class="flex justify-between items-center">
                    <div class="flex w-full md:w-auto items-center gap-2">
                        <div class="px-3 h-8 shrink-0 bg-white/20 text-white rounded-xl flex items-center justify-center font-black text-[10px] uppercase whitespace-nowrap border border-white/20 shadow-sm backdrop-blur-sm">Pustu Ke-${index}</div>
                        <input type="text" id="pustu-input-sel-${id}" list="pustu-datalist-${id}" value="${pustuNameVal}" onchange="updatePustuRef('${id}', this.value)" placeholder="Ketik / Pilih Pustu..." class="w-full md:w-64 p-2 bg-white/95 border-transparent rounded-lg font-bold text-xs h-8 outline-none focus:ring-2 focus:ring-orange-200 transition-all text-slate-900 placeholder:text-slate-400">
                        <datalist id="pustu-datalist-${id}">
                            ${options}
                        </datalist>
                        <button onclick="confirmPustuSelection('${id}')" class="px-4 py-1.5 rounded-lg bg-white/20 text-white font-black text-[10px] hover:bg-white/30 hover:-translate-y-1 transition-all shadow-lg border border-white/20 uppercase tracking-widest hidden md:block">PILIH</button>
                    </div>
                    <button onclick="deletePustuEntry('${id}')" class="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-all" title="Hapus"><i data-lucide="trash-2" size="14"></i></button>
                </div>
                <button onclick="confirmPustuSelection('${id}')" class="w-full px-4 py-1.5 rounded-lg bg-white/20 text-white font-black text-[10px] transition-all shadow-lg border border-white/20 uppercase tracking-widest block md:hidden mt-3">PILIH PUSTU</button>
            </div>
            
            <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm border-t-4 border-t-emerald-500" id="pustu-fields-container-${id}" style="display: ${displayFields};">
                <div class="mb-4 pb-4 border-b border-slate-50 flex justify-between items-center">
                    <p class="text-[10px] font-black text-emerald-600 uppercase tracking-widest flex items-center gap-2 italic">
                        <i data-lucide="info" size="10"></i> Rincian Data Pustu
                    </p>
                    <button onclick="window.savePustuEntry('${id}', this)" class="px-4 py-1.5 bg-rose-600 text-white rounded-lg font-black text-[11px] uppercase tracking-widest hover:bg-rose-700 transition-all shadow-md shadow-rose-100 flex items-center gap-2">
                        <i data-lucide="check" size="10"></i> SIMPAN PUSTU
                    </button>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4" id="pustu-fields-${id}">
                    <!-- Dynamic Pustu Fields -->
                </div>
                <div class="mt-6 pt-4 border-t border-slate-50 flex justify-end">
                    <button onclick="window.savePustuEntry('${id}', this)" class="px-6 py-2 bg-rose-600 text-white rounded-xl font-black text-[10px] uppercase tracking-[0.2em] hover:bg-rose-700 transition-all shadow-lg shadow-rose-100 flex items-center gap-2">
                        <i data-lucide="check" size="12"></i> SIMPAN DATA PUSTU INI
                    </button>
                </div>
            </div>
        `;
            parent.appendChild(card);

            // Render Pustu Dynamic Fields inside the card
            await renderPustuDynamicFields(id, data.nilaiField || {});
            window.refreshIcons();
        }

        window.confirmPustuSelection = async (id) => {
            const inputVal = document.getElementById(`pustu-input-sel-${id}`).value;
            if (!inputVal) return alert("Silakan ketik atau pilih nama Pustu terlebih dahulu!");
            await window.updatePustuRef(id, inputVal);
            document.getElementById(`pustu-fields-container-${id}`).style.display = 'block';
        };

        async function renderPustuDynamicFields(entryId, values) {
            const q = query(collection(db, "customFields"), where("targetGroup", "==", "PUSTU"));
            const snap = await getDocs(q);
            const parent = document.getElementById(`pustu-fields-${entryId}`);

            let fields = [];
            snap.forEach(fDoc => {
                fields.push({ id: fDoc.id, ...fDoc.data() });
            });
            fields.sort((a, b) => (a.order || 0) - (b.order || 0));

            fields.forEach(f => {
                const val = values[f.id] || '';
                parent.appendChild(createFieldInput(f, f.id, val, `pustu-input-${entryId}`));
            });
        }

        window.updatePustuRef = async (id, pustuId) => {
            window.invalidateCache(); await updateDoc(doc(db, "dataInputPustu", id), { pustuId });
        };

        window.deletePustuEntry = async (id) => {
            if (await window.showConfirm("Hapus entri data Pustu ini?")) {
                window.invalidateCache(); await deleteDoc(doc(db, "dataInputPustu", id));
                await loadPustuEntries();
            }
        };

        // Helper function for uploading with progress (Now Using Cloudinary - 100% FREE)
        window.uploadFileWithReport = (file, path, label) => {
            return new Promise((resolve, reject) => {
                // 1. Validate Extension (Hanya JPG, JPEG, PNG)
                const allowed = ['jpg', 'jpeg', 'png'];
                const ext = file.name.split('.').pop().toLowerCase();
                if (!allowed.includes(ext)) {
                    alert(`❌ FILE DITOLAK: ${file.name}\nMohon gunakan hanya format Gambar (JPG, JPEG, atau PNG).`);
                    return reject("Invalid file type");
                }

                const btn = document.querySelector('button[onclick="saveUnitData_v2()"]');

                // Cloudinary Config - Milik Bapak
                const cloudName = 'dmqb84m1n';
                const uploadPreset = 'yyb9xjrd';
                const url = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;

                const xhr = new XMLHttpRequest();
                const formData = new FormData();

                formData.append('file', file);
                formData.append('upload_preset', uploadPreset);
                formData.append('folder', 'puskesmas_dashboard');

                xhr.open('POST', url, true);
                // [FIXED] Add 60-second timeout to prevent infinite hang
                xhr.timeout = 60000;

                xhr.upload.onprogress = (e) => {
                    if (e.lengthComputable) {
                        const progress = Math.round((e.loaded / e.total) * 100);
                        if (btn) btn.innerHTML = `Mengunggah ke Cloud ${label} (${progress}%)...`;
                    }
                };

                xhr.onload = () => {
                    try {
                        const response = JSON.parse(xhr.responseText);
                        if (xhr.status === 200) {
                            resolve(response.secure_url);
                        } else {
                            console.error("Cloudinary Error Response:", response);
                            alert("Gagal Upload ke Cloudinary: " + (response.error ? response.error.message : "Error tidak dikenal"));
                            reject(response.error);
                        }
                    } catch (err) {
                        reject(err);
                    }
                };

                xhr.onerror = () => {
                    alert("Koneksi ke Cloudinary Terputus/Gagal. Periksa internet Anda.");
                    reject("Network error");
                };

                xhr.ontimeout = () => {
                    alert("Upload timeout setelah 60 detik. Periksa koneksi internet Anda dan coba lagi.");
                    reject("Upload timeout");
                };

                xhr.send(formData);
            });
        };

        window.savePustuEntry = async (entryId, btn) => {
            const origHTML = btn.innerHTML;
            try {
                btn.innerHTML = 'Validasi...';
                btn.disabled = true;

                const nilaiField = {};
                const entryInputs = document.querySelectorAll(`.pustu-input-${entryId}`);
                
                // 1. Mandatory Validation (Full Audit)
                const missingFields = [];
                for (let j = 0; j < entryInputs.length; j++) {
                    const inp = entryInputs[j];
                    const label = inp.getAttribute('data-label');
                    const isRequired = inp.getAttribute('data-required') === 'true';
                    const val = inp.value.trim();
                    if (isRequired && !val) {
                        missingFields.push(label);
                    }
                }

                if (missingFields.length > 0) {
                    alert(`❌ DATA TIDAK LENGKAP:\nHarap isi field berikut sebelum menyimpan:\n\n- ${missingFields.join('\n- ')}`);
                    btn.innerHTML = origHTML;
                    btn.disabled = false;
                    return;
                }

                btn.innerHTML = 'Mengunggah Foto...';
                // 2. Process Files & Data
                for (let j = 0; j < entryInputs.length; j++) {
                    const inp = entryInputs[j];
                    const fId = inp.getAttribute('data-field-id');
                    const fileInput = document.getElementById(`file-${fId}-pustu-input-${entryId}`);

                    if (fileInput && fileInput.files.length > 0) {
                        const file = fileInput.files[0];
                        const path = `pustu/${entryId}/${fId}_${file.name.replace(/[^a-z0-9.]/gi, '_')}`;
                        const url = await window.uploadFileWithReport(file, path, "Foto Pustu");
                        nilaiField[fId] = url;
                    } else {
                        let val = inp.value;
                        if (val && typeof val === 'string' && val.includes('drive.google.com')) {
                            val = window.convertGDriveLink(val);
                        }
                        nilaiField[fId] = val;
                    }
                }

                btn.innerHTML = 'Menyimpan ke Database...';
                window.invalidateCache(); await updateDoc(doc(db, "dataInputPustu", entryId), { nilaiField, lastUpdate: new Date() });

                btn.innerHTML = origHTML;
                btn.disabled = false;
                alert("✅ DATA PUSTU BERHASIL DISIMPAN!");
                window.loadSubAdminData();
            } catch (e) {
                console.error("Pustu Save Error:", e);
                alert("Gagal menyimpan data Pustu: " + e.message);
                btn.innerHTML = origHTML;
                btn.disabled = false;
            }
        };

        window.saveUnitData_v2 = async () => {
            try {
                const btn = document.querySelector('button[onclick="saveUnitData_v2()"]');
                const origHTML = btn.innerHTML;
                btn.innerHTML = 'Menyiapkan Data...';
                btn.disabled = true;

                const data = {
                    updated_at: new Date()
                };

                // 1. Process Induk & Gedung Dynamic Fields and File Uploads (Full Audit Validation)
                const pkmDynamicInps = document.querySelectorAll('.pkm-dynamic-input');
                const missingFields = [];
                
                for (let i = 0; i < pkmDynamicInps.length; i++) {
                    const inp = pkmDynamicInps[i];
                    const isRequired = inp.getAttribute('data-required') === 'true';
                    const label = inp.getAttribute('data-label');
                    if (isRequired && !inp.value.trim()) {
                        missingFields.push(label);
                    }
                }

                if (missingFields.length > 0) {
                    alert(`❌ UPDATE GAGAL:\nAda beberapa field wajib yang belum diisi:\n\n- ${missingFields.join('\n- ')}`);
                    btn.innerHTML = origHTML;
                    btn.disabled = false;
                    return;
                }

                for (let i = 0; i < pkmDynamicInps.length; i++) {
                    const inp = pkmDynamicInps[i];
                    const fId = inp.getAttribute('data-field-id');

                    const fileInput = document.getElementById(`file-${fId}-pkm-dynamic-input`);
                    if (fileInput && fileInput.files.length > 0) {
                        const file = fileInput.files[0];
                        const path = `puskesmas/${currentUnitId}/${fId}_${file.name.replace(/[^a-z0-9.]/gi, '_')}`;
                        const url = await window.uploadFileWithReport(file, path, "Foto Utama");
                        data[fId] = url;
                    } else {
                        let val = inp.value;
                        if (val && typeof val === 'string' && val.includes('drive.google.com')) {
                            val = window.convertGDriveLink(val);
                        }
                        data[fId] = val;
                    }
                }

                btn.innerHTML = "Menyimpan Metadata Induk...";
                window.invalidateCache(); await updateDoc(doc(db, "pkm_units", currentUnitId), data);

                // 2. Process ALL Pustu Entries (Optional: usually handled individually now, but keep for full sync)
                const entryGroups = document.querySelectorAll('.pustu-entry-group');
                for (let i = 0; i < entryGroups.length; i++) {
                    const group = entryGroups[i];
                    const entryId = group.id.replace('pustu-card-', '');
                    const saveBtn = group.querySelector(`button[onclick^="window.savePustuEntry"]`);
                    if (saveBtn) await window.savePustuEntry(entryId, saveBtn);
                }

                btn.innerHTML = origHTML;
                btn.disabled = false;
                alert("✅ SELURUH DATA PKM & PUSTU BERHASIL DISIMPAN!");
                window.loadSubAdminData();
            } catch (e) {
                console.error("Save Error Global:", e);
                alert("Gagal menyimpan data: " + e.message);
                const btn = document.querySelector('button[onclick="saveUnitData_v2()"]');
                if (btn) {
                    btn.innerHTML = 'SIMPAN PERUBAHAN';
                    btn.disabled = false;
                }
            }
        };

        window.showAdminSection = (id) => {
            console.log("[Admin] Showing section:", id);
            localStorage.setItem('active_admin_section', id); // PERSISTENCE
            // Hide all sections first
            document.querySelectorAll('.admin-section').forEach(s => {
                s.classList.add('hidden');
                s.style.display = 'none';
            });

            // Show target
            const target = document.getElementById('admin-section-' + id);
            if (target) {
                target.classList.remove('hidden');
                target.style.display = 'block';
            }

            // [FIXED] Consolidated sidebar button styling with role-specific colors
            document.querySelectorAll('.admin-side-btn').forEach(b => {
                b.classList.remove('active', 'bg-emerald-600', 'bg-blue-600', 'bg-orange-600', 'text-white', 'shadow-xl', 'font-black');
                b.classList.add('text-slate-800', 'font-bold');
            });

            const btn = document.getElementById('side-' + id);
            if (btn) {
                btn.classList.remove('text-slate-800', 'font-bold');
                btn.classList.add('active', 'text-white', 'shadow-xl', 'font-black');
                // Role-specific button color
                if (id === 'sarpras') {
                    btn.classList.add('bg-blue-600');
                } else if (id === 'pengawas') {
                    btn.classList.add('bg-orange-600');
                } else {
                    btn.classList.add('bg-emerald-600');
                }
            }

            // Load section-specific data
            if (id === 'fields') window.loadCustomFieldsTable();
            if (id === 'units' || id === 'summary') window.loadAdminData();
            if (id === 'users') { window.loadAdminData(); window.loadPublicUserData(); }
            if (id === 'bulk') window.initBulkTools();
            // [FIXED] Merged sarpras/pengawas data loading from removed duplicate
            if (id === 'sarpras') {
                getDoc(doc(db, "pkm_settings", "sarpras_auth")).then(d => {
                    if (d.exists()) {
                        const el = document.getElementById('sarpras-new-pass');
                        if (el) el.value = d.data().password;
                    }
                }).catch(e => console.error("Sarpras auth load error:", e));
            } else if (id === 'pengawas') {
                window.loadPengawasAccounts();
            }
            window.refreshIcons();
        };

        window.openFieldModal = (id = null) => {
            const modal = document.getElementById('modal-field');
            const form = document.getElementById('field-form');
            form.reset();
            const elId = document.getElementById('f-id'); if (elId) elId.value = id || '';
            const elTitle = document.getElementById('field-modal-title'); if (elTitle) elTitle.textContent = id ? "Edit Field" : "Tambah Field Baru";
            modal.classList.remove('hidden');
            modal.classList.add('flex');
            if (id) populateFieldData(id);
            window.refreshIcons();
        };

        window.closeFieldModal = () => {
            document.getElementById('modal-field').classList.add('hidden');
        };

        window.toggleFieldOptions = () => {
            const type = document.getElementById('f-type').value;
            const area = document.getElementById('f-options-area');
            area.classList.toggle('hidden', type !== 'dropdown' && type !== 'checkbox');
        };

        window.saveField = async () => {
            const id = document.getElementById('f-id').value;
            const newOrder = parseInt(document.getElementById('f-order').value) || 1;
            const data = {
                label: document.getElementById('f-label').value,
                type: document.getElementById('f-type').value,
                targetGroup: document.getElementById('f-group').value,
                required: document.getElementById('f-required').checked,
                order: newOrder,
                options: document.getElementById('f-options').value.split(',').map(o => o.trim()).filter(o => o !== '')
            };

            try {
                // AUTO-SHIFT LOGIC: If we insert a field, shift subsequent fields forward
                const q = query(collection(db, "customFields"), where("order", ">=", newOrder));
                const snap = await getDocs(q);
                
                if (!snap.empty) {
                    const batch = writeBatch(db);
                    snap.forEach(d => {
                        // Only shift if it's not the field we are currently editing
                        if (d.id !== id) {
                            batch.update(d.ref, { order: d.data().order + 1 });
                        }
                    });
                    await batch.commit();
                }

                window.invalidateCache();
                if (id) {
                    await updateDoc(doc(db, "customFields", id), data);
                } else {
                    await addDoc(collection(db, "customFields"), data);
                }

                closeFieldModal();
                loadCustomFieldsTable();
            } catch (e) { alert("Gagal menyimpan field: " + e.message); }
        };

        async function populateFieldData(id) {
            const snap = await getDoc(doc(db, "customFields", id));
            if (!snap.exists()) return;
            const d = snap.data();
            document.getElementById('f-label').value = d.label;
            document.getElementById('f-type').value = d.type;
            document.getElementById('f-group').value = d.targetGroup;
            document.getElementById('f-required').checked = d.required;
            document.getElementById('f-order').value = d.order;
            document.getElementById('f-options').value = (d.options || []).join(', ');
            toggleFieldOptions();
        }
        window.deleteField = async (id) => {
            window.showCustomConfirm({
                title: "Hapus Kolom",
                message: "Apakah Anda yakin ingin menghapus kolom/pertanyaan ini secara permanen?",
                color: 'rose',
                okText: "YA, HAPUS",
                onConfirm: async () => {
                    try {
                        window.invalidateCache(); await deleteDoc(doc(db, "customFields", id));
                        loadCustomFieldsTable();

                    } catch (e) {
                        alert("Gagal Hapus Kolom: " + e.message);
                    }
                }
            });
        };

        window.loadCustomFieldsTable = async () => {
            const parent = document.getElementById('admin-field-list');
            if (!parent) return;
            parent.innerHTML = '<tr><td colspan="6" class="p-12 text-center text-slate-300">Memuat konfigurasi...</td></tr>';

            const q = query(collection(db, "customFields"), orderBy("order", "asc"));
            const snap = await getDocs(q);
            parent.innerHTML = '';

            if (snap.empty) {
                parent.innerHTML = '<tr><td colspan="6" class="p-12 text-center text-slate-700">Belum ada field kustom. Silakan tambah baru.</td></tr>';
            }

            snap.forEach(d => {
                const f = d.data();
                const tr = document.createElement('tr');
                let typeDisplay = `<span class="text-[11px] text-slate-700 font-bold">${window.toTitleCase(f.type)}</span>`;
                if (f.type === 'dropdown') {
                    typeDisplay += `<div class="mt-1 text-[11px] text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg inline-block whitespace-normal break-words max-w-xs font-bold ring-1 ring-emerald-500/20">Opsi: ${(f.options || []).map(o => window.toTitleCase(o)).join(', ')}</div>`;
                }

                tr.innerHTML = `
                <td class="px-4 py-0.5 text-emerald-600 font-bold text-[11px]">#${f.order}</td>
                <td class="px-4 py-0.5 font-bold text-slate-700 text-[11px]">${f.label}</td>
                <td class="px-4 py-0.5"><span class="px-2 py-0.5 rounded-lg font-bold text-[11px] ${f.targetGroup === 'PUSKESMAS' ? 'bg-blue-50 text-blue-600' : 'bg-purple-50 text-purple-600'}">${window.toTitleCase(f.targetGroup)}</span></td>
                <td class="px-4 py-0.5">${typeDisplay}</td>
                <td class="px-4 py-0.5 text-[11px] font-bold text-slate-700">${f.required ? 'Wajib' : 'Opsional'}</td>
                <td class="px-4 py-0.5 text-right whitespace-nowrap">
                    <button class="p-1 text-blue-500 hover:bg-blue-50 rounded-lg transition-all" onclick="openFieldModal('${d.id}')">
                        <i data-lucide="edit-2" style="width:12px;height:12px;display:inline-block;"></i>
                    </button>
                    <button class="p-1 text-red-500 hover:bg-red-50 rounded-lg transition-all" onclick="deleteField('${d.id}')">
                        <i data-lucide="trash-2" style="width:12px;height:12px;display:inline-block;"></i>
                    </button>
                </td>
            `;
                parent.appendChild(tr);
            });
            window.refreshIcons();
        };

        window.repairFieldMapping = async () => {
            if (!(await window.showConfirm("⚠️ PERBAIKI PEMETAAN DATA\n\nSistem akan memindahkan data lama (berbasis label) ke format ID baru agar ganti nama kolom tidak merusak data. Proses ini mungkin memakan waktu beberapa menit. Lanjutkan?"))) return;

            try {
                const btn = document.querySelector('button[onclick="window.repairFieldMapping()"]');
                const orig = btn.innerHTML;
                btn.innerHTML = '<i class="animate-spin" data-lucide="loader-2"></i> MEMPROSES...';
                btn.disabled = true;
                window.refreshIcons();

                // 1. Fetch Field Map
                const fieldsSnap = await cachedGetDocs(collection(db, "customFields"), "customFields");
                const labelToIdMap = {};
                fieldsSnap.forEach(d => {
                    const f = d.data();
                    if (f.label) labelToIdMap[f.label.trim()] = d.id;
                });

                let totalUnits = 0;
                let totalPustus = 0;

                // 2. Process INDUK (pkm_units)
                const uSnap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                for (const uDoc of uSnap.docs) {
                    const data = uDoc.data();
                    const updateObj = {};
                    let hasChange = false;

                    Object.keys(data).forEach(key => {
                        // If key matches a label, migrate it to ID key
                        if (labelToIdMap[key]) {
                            const val = data[key];
                            const targetId = labelToIdMap[key];
                            if (val !== undefined && val !== null) {
                                // Only migrate if target ID doesn't have data yet OR if we want to overwrite
                                updateObj[targetId] = val;
                                updateObj[key] = deleteField(); // Remove legacy key
                                hasChange = true;
                            }
                        }
                    });

                    if (hasChange) {
                        window.invalidateCache(); await updateDoc(doc(db, "pkm_units", uDoc.id), updateObj);
                        totalUnits++;
                    }
                }

                // 3. Process PUSTU (dataInputPustu)
                const pSnap = await cachedGetDocs(collection(db, "dataInputPustu"), "dataInputPustu");
                for (const pDoc of pSnap.docs) {
                    const data = pDoc.data();
                    const nilaiField = data.nilaiField || {};
                    const newNilaiField = { ...nilaiField };
                    let hasChange = false;

                    Object.keys(nilaiField).forEach(key => {
                        if (labelToIdMap[key]) {
                            const val = nilaiField[key];
                            const targetId = labelToIdMap[key];
                            newNilaiField[targetId] = val;
                            delete newNilaiField[key];
                            hasChange = true;
                        }
                    });

                    if (hasChange) {
                        window.invalidateCache(); await updateDoc(doc(db, "dataInputPustu", pDoc.id), { nilaiField: newNilaiField });
                        totalPustus++;
                    }
                }

                btn.innerHTML = orig;
                btn.disabled = false;
                window.refreshIcons();
                alert(`✅ MIGRASI SELESAI!\n\nUnit Induk Diperbarui: ${totalUnits}\nUnit Pustu Diperbarui: ${totalPustus}\n\nData sekarang sudah aman meskipun label kolom diubah.`);
            } catch (e) {
                console.error("Migration Error:", e);
                alert("Gagal melakukan migrasi: " + e.message);
                const btn = document.querySelector('button[onclick="window.repairFieldMapping()"]');
                if (btn) {
                    btn.innerHTML = '<i data-lucide="wrench" size="16"></i> PERBAIKI PEMETAAN DATA';
                    btn.disabled = false;
                    window.refreshIcons();
                }
            }
        };

        window.seedInitialFields = async () => {
            if (!(await window.showConfirm("Anda yakin ingin menyuntikkan 60+ Field Default ke database? Ini mungkin membutuhkan waktu beberapa detik."))) return;
            try {
                const btn = document.querySelector('button[onclick="seedInitialFields()"]');
                const orig = btn.innerHTML;
                btn.innerHTML = 'Memproses...';
                btn.disabled = true;

                const fields = [
                    { label: "Nomor Telepon Puskesmas", type: "text", order: 5, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Alamat Lengkap Puskesmas", type: "textarea", order: 6, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Nama Kepala Puskesmas", type: "text", order: 7, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Layanan", type: "text", order: 8, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Jenis Puskesmas", type: "dropdown", options: ["Non Rawat Inap", "Rawat Inap"], order: 9, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Jumlah Penduduk Wilayah Kerja", type: "number", order: 10, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Desa Wilayah Kerja", type: "textarea", order: 11, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Rata-rata Kunjungan per Hari", type: "number", order: 12, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Titik Koordinat Induk", type: "text", order: 13, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Kapasitas Listrik PLN (KVA)", type: "number", order: 14, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Kapasitas Genset (KVA)", type: "number", order: 15, required: false, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Kapasitas IPAL (m3)", type: "number", order: 16, required: false, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Izin Lingkungan", type: "dropdown", options: ["Ada", "Tidak Ada", "Proses"], order: 17, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Luas Lahan (m2)", type: "number", order: 18, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Kontur Lahan", type: "dropdown", options: ["Datar", "Miring", "Bergelombang"], order: 19, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Status Kepemilikan Lahan", type: "dropdown", options: ["Milik Sendiri", "Sewa", "Pinjam Pakai"], order: 20, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Lokasi Lahan", type: "text", order: 21, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Dekat dengan Sutet", type: "dropdown", options: ["Ya", "Tidak"], order: 22, required: true, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Dokumen PBG", type: "file", order: 23, required: false, targetGroup: "PROFIL PUSKESMAS" },
                    { label: "Dokumen SLF", type: "file", order: 24, required: false, targetGroup: "PROFIL PUSKESMAS" },

                    { label: "Luas Lantai 1 / Dasar (m2)", type: "number", order: 101, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Luas Total Lantai (m2)", type: "number", order: 102, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Jumlah Lantai", type: "number", order: 103, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Fungsi Bangunan", type: "text", order: 104, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Tahun Dibangun", type: "number", order: 105, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Tahun Direhabilitasi", type: "number", order: 106, required: false, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Kondisi Gedung", type: "dropdown", options: ["Baik", "Rusak Ringan", "Rusak Berat"], order: 107, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Warna Cat Dominan", type: "text", order: 108, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Warna Cat Lainnya", type: "text", order: 109, required: false, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Kondisi Pagar", type: "dropdown", options: ["Baik", "Rusak", "Tidak Ada"], order: 110, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Warna Cat Pagar", type: "text", order: 111, required: false, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Memenuhi Permenkes 19 (Semua Cluster)", type: "dropdown", options: ["Ya", "Tidak", "Sebagian"], order: 112, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Puskesmas Berada di 1 Bangunan", type: "dropdown", options: ["Ya", "Tidak"], order: 113, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Foto Induk 1", type: "file", order: 114, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Foto Induk 2", type: "file", order: 115, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Foto Induk 3", type: "file", order: 116, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Foto Induk 4", type: "file", order: 117, required: true, targetGroup: "GEDUNG INDUK / UTAMA" },
                    { label: "Foto Induk 5", type: "file", order: 118, required: false, targetGroup: "GEDUNG INDUK / UTAMA" },

                    { label: "Nama Gedung Kedua", type: "text", order: 201, required: false, targetGroup: "GEDUNG KEDUA" },
                    { label: "Tahun Dibangun Bgn2", type: "number", order: 202, required: false, targetGroup: "GEDUNG KEDUA" },
                    { label: "Tahun Direhabilitasi Bgn2", type: "number", order: 203, required: false, targetGroup: "GEDUNG KEDUA" },
                    { label: "Kondisi Bangunan 2", type: "dropdown", options: ["Baik", "Rusak Ringan", "Rusak Berat"], order: 204, required: false, targetGroup: "GEDUNG KEDUA" },
                    { label: "Foto Bangunan 2-1", type: "file", order: 205, required: false, targetGroup: "GEDUNG KEDUA" },
                    { label: "Foto Bangunan 2-2", type: "file", order: 206, required: false, targetGroup: "GEDUNG KEDUA" },
                    { label: "Foto Bangunan 2-3", type: "file", order: 207, required: false, targetGroup: "GEDUNG KEDUA" },
                    { label: "Foto Bangunan 2-4", type: "file", order: 208, required: false, targetGroup: "GEDUNG KEDUA" },
                    { label: "Foto Bangunan 2-5", type: "file", order: 209, required: false, targetGroup: "GEDUNG KEDUA" },

                    { label: "Nama Gedung Ketiga", type: "text", order: 301, required: false, targetGroup: "GEDUNG KETIGA" },
                    { label: "Tahun Dibangun Bgn3", type: "number", order: 302, required: false, targetGroup: "GEDUNG KETIGA" },
                    { label: "Tahun Direhabilitasi Bgn3", type: "number", order: 303, required: false, targetGroup: "GEDUNG KETIGA" },
                    { label: "Kondisi Bangunan 3", type: "dropdown", options: ["Baik", "Rusak Ringan", "Rusak Berat"], order: 304, required: false, targetGroup: "GEDUNG KETIGA" },
                    { label: "Foto Bangunan 3-1", type: "file", order: 305, required: false, targetGroup: "GEDUNG KETIGA" },
                    { label: "Foto Bangunan 3-2", type: "file", order: 306, required: false, targetGroup: "GEDUNG KETIGA" },
                    { label: "Foto Bangunan 3-3", type: "file", order: 307, required: false, targetGroup: "GEDUNG KETIGA" },

                    { label: "Nama Gedung Keempat", type: "text", order: 401, required: false, targetGroup: "GEDUNG KEEMPAT" },
                    { label: "Tahun Dibangun Bgn4", type: "number", order: 402, required: false, targetGroup: "GEDUNG KEEMPAT" },
                    { label: "Tahun Direhabilitasi Bgn4", type: "number", order: 403, required: false, targetGroup: "GEDUNG KEEMPAT" },
                    { label: "Kondisi Bangunan 4", type: "dropdown", options: ["Baik", "Rusak Ringan", "Rusak Berat"], order: 404, required: false, targetGroup: "GEDUNG KEEMPAT" },
                    { label: "Foto Bangunan 4-1", type: "file", order: 405, required: false, targetGroup: "GEDUNG KEEMPAT" },
                    { label: "Foto Bangunan 4-2", type: "file", order: 406, required: false, targetGroup: "GEDUNG KEEMPAT" },
                    { label: "Foto Bangunan 4-3", type: "file", order: 407, required: false, targetGroup: "GEDUNG KEEMPAT" },

                    { label: "Titik Koordinat", type: "text", order: 501, required: true, targetGroup: "PUSTU" },
                    { label: "Alamat", type: "textarea", order: 502, required: true, targetGroup: "PUSTU" },
                    { label: "Wilayah Kerja", type: "text", order: 503, required: true, targetGroup: "PUSTU" },
                    { label: "Jumlah Penduduk", type: "number", order: 504, required: true, targetGroup: "PUSTU" },
                    { label: "Hari Layanan", type: "text", order: 505, required: true, targetGroup: "PUSTU" },
                    { label: "Rata-Rata Pasien/Minggu", type: "number", order: 506, required: true, targetGroup: "PUSTU" },
                    { label: "Luas Lahan", type: "number", order: 507, required: false, targetGroup: "PUSTU" },
                    { label: "Status Lahan", type: "dropdown", options: ["Milik Sendiri", "Sewa", "Pinjam Pakai"], order: 508, required: true, targetGroup: "PUSTU" },
                    { label: "Lokasi Pustu", type: "text", order: 509, required: true, targetGroup: "PUSTU" },
                    { label: "Luas Bangunan", type: "number", order: 510, required: true, targetGroup: "PUSTU" },
                    { label: "Kondisi Bangunan", type: "dropdown", options: ["Baik", "Rusak Ringan", "Rusak Berat"], order: 511, required: true, targetGroup: "PUSTU" },
                    { label: "Tahun Dibangun/Direvit", type: "number", order: 512, required: false, targetGroup: "PUSTU" },
                    { label: "Tahun Direhabilitasi", type: "number", order: 513, required: false, targetGroup: "PUSTU" },
                    { label: "Foto 1", type: "file", order: 514, required: true, targetGroup: "PUSTU" },
                    { label: "Foto 2", type: "file", order: 515, required: true, targetGroup: "PUSTU" },
                    { label: "Foto 3", type: "file", order: 516, required: true, targetGroup: "PUSTU" },
                    { label: "Foto 4", type: "file", order: 517, required: false, targetGroup: "PUSTU" },
                    { label: "Foto 5", type: "file", order: 518, required: false, targetGroup: "PUSTU" }
                ];

                for (const f of fields) {
                    const q = query(collection(db, "customFields"), where("label", "==", f.label), where("targetGroup", "==", f.targetGroup));
                    const snap = await getDocs(q);
                    if (snap.empty) {
                        window.invalidateCache(); await addDoc(collection(db, "customFields"), f);
                    }
                }

                btn.innerHTML = orig;
                btn.disabled = false;
                alert("Berhasil menyuntikkan semua Field Default ke Database!");
                window.loadCustomFieldsTable();
            } catch (e) {
                alert("Gagal: " + e.message);
            }
        };

        // --- ANALISIS & QUERY DATA MODULE (NEW) ---
        let queryDataCache = [];
        let queryFieldsCache = [];
        let currentQueryMode = 'KONDISI';

        window.initQueryModule = async () => {
            const head = document.getElementById('query-table-head');
            const body = document.getElementById('query-table-body');
            const tiles = document.getElementById('query-summary-tiles');

            head.innerHTML = '';
            body.innerHTML = '<tr><td colspan="10" class="p-12 text-center text-slate-300 font-bold animate-pulse">Menghubungkan ke Database...</td></tr>';
            tiles.innerHTML = '<div class="col-span-full h-24 bg-slate-50 rounded-2xl animate-pulse"></div>';

            try {
                // 1. Load Custom Fields definitions
                const fSnap = await cachedGetDocs(collection(db, "customFields"), "customFields");
                queryFieldsCache = [];
                fSnap.forEach(d => queryFieldsCache.push({ id: d.id, ...d.data() }));

                // 2. Load Puskesmas & Pustu
                const uSnap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                const pSnap = await cachedGetDocs(collection(db, "dataInputPustu"), "dataInputPustu");

                queryDataCache = [];
                uSnap.forEach(d => queryDataCache.push({ id: d.id, source: 'PUSKESMAS', ...d.data() }));
                pSnap.forEach(d => {
                    const p = d.data();
                    const parent = queryDataCache.find(u => u.id === p.parentIndukId);
                    queryDataCache.push({ 
                        id: d.id, 
                        source: 'PUSTU', 
                        name: p.pustuId,
                        wilayah: parent ? parent.wilayah : '-',
                        kecamatan: parent ? parent.kecamatan : '-',
                        ...(p.nilaiField || {}) 
                    });
                });

                window.setQueryMode(currentQueryMode);
            } catch (e) {
                body.innerHTML = `<tr><td colspan="10" class="p-12 text-center text-red-400 font-bold">Gagal memuat data: ${e.message}</td></tr>`;
            }
        };

        window.setQueryMode = (mode) => {
            currentQueryMode = mode;
            // Update UI Tabs
            document.querySelectorAll('.recap-tab-btn').forEach(btn => {
                btn.classList.toggle('active', btn.id === 'btn-recap-' + mode);
            });
            window.applyQueryFilters();
        };

        // Helper Utilities for Query Module
        const parseNum = (v) => {
            if (!v) return 0;
            let s = String(v).replace(/[^0-9.,]/g, '');
            if (!s) return 0;
            if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.');
            else if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
            return parseFloat(s) || 0;
        };

        const getFieldId = (source, keywords) => {
            const group = source === 'PUSKESMAS' ? ['PROFIL PUSKESMAS', 'GEDUNG INDUK / UTAMA'] : ['PUSTU'];
            const match = queryFieldsCache.find(f => 
                keywords.some(kw => f.label.toLowerCase().includes(kw.toLowerCase())) && 
                group.includes(f.targetGroup)
            );
            return match ? match.id : null;
        };

        window.applyQueryFilters = () => {
            const wilayah = document.getElementById('query-filter-wilayah').value;
            const type = document.getElementById('query-filter-type').value;
            const kondisi = document.getElementById('query-filter-kondisi').value;
            const search = document.getElementById('query-search-text').value.toLowerCase();
            
            const filtered = queryDataCache.filter(d => {
                // Robust Wilayah Matching
                const dWilayah = String(d.wilayah || '').toUpperCase();
                const matchWilayah = wilayah === 'ALL' || dWilayah.includes(wilayah.toUpperCase());
                
                // Facility Type Matching
                const matchType = type === 'ALL' || d.source === type;

                // Condition Matching
                let matchKondisi = true;
                if (kondisi !== 'ALL') {
                    const fId = getFieldId(d.source, ['Kondisi Gedung', 'Kondisi Bangunan']);
                    const status = String(d[fId] || '').trim().toLowerCase();
                    matchKondisi = status === kondisi.toLowerCase();
                }

                const matchSearch = String(d.name || '').toLowerCase().includes(search) || 
                                  String(d.kecamatan || '').toLowerCase().includes(search);
                return matchWilayah && matchType && matchKondisi && matchSearch;
            });

            window.renderRecap(currentQueryMode, filtered);
        };

        window.renderRecap = (mode, data) => {
            const head = document.getElementById('query-table-head');
            const body = document.getElementById('query-table-body');
            const tiles = document.getElementById('query-summary-tiles');

            head.innerHTML = '';
            body.innerHTML = '';
            tiles.innerHTML = '';

            const formatVal = (v) => (v === undefined || v === null || v==='') ? '-' : v;

            if (mode === 'KONDISI') {
                head.innerHTML = '<th>No</th><th>Jenis</th><th>Nama Unit</th><th>Wilayah</th><th>Status Kondisi</th>';
                let stats = { Baik:0, 'Rusak Ringan':0, 'Rusak Sedang':0, 'Rusak Berat':0, '-':0 };
                
                let rowsHtml = '';
                data.forEach((d, i) => {
                    const fId = getFieldId(d.source, ['Kondisi Gedung', 'Kondisi Bangunan']);
                    const status = formatVal(d[fId]);
                    if (stats[status] !== undefined) stats[status]++; else stats['-']++;
                    
                    const statusLower = status.toLowerCase();
                    const statusColor = statusLower.includes('berat') ? 'text-rose-600 bg-rose-50' : 
                                      (statusLower.includes('sedang') ? 'text-orange-600 bg-orange-50' :
                                      (statusLower.includes('ringan') ? 'text-amber-600 bg-amber-50' : 
                                      (statusLower.includes('baik') ? 'text-emerald-600 bg-emerald-50' : 'text-slate-700')));

                    rowsHtml += `
                        <tr>
                            <td class="py-1 px-4 text-slate-700 text-xs">${i+1}</td>
                            <td class="py-1 px-4"><span class="text-[11px] font-black px-2 py-0.5 rounded bg-slate-100 text-slate-800">${window.toTitleCase(sanitize(d.source))}</span></td>
                            <td class="py-1 px-4 font-bold text-slate-700">${window.toTitleCase(sanitize(d.name))}</td>
                            <td class="py-1 px-4 text-xs font-medium">${window.toTitleCase(sanitize(d.wilayah))}</td>
                            <td class="py-1 px-4"><span class="px-3 py-0.5 rounded-lg text-[12px] font-black ${statusColor}">${window.toTitleCase(sanitize(status))}</span></td>
                        </tr>
                    `;
                });
                body.innerHTML = rowsHtml;

                // Tiles removed per user request
            } else if (mode === 'LAHAN' || mode === 'BANGUNAN') {
                const isLahan = mode === 'LAHAN';
                const label = isLahan ? 'Luas Lahan' : 'Luas Bangunan';
                const keywords = isLahan ? ['Luas Lahan'] : ['Luas Total Lantai', 'Luas Bangunan'];
                
                head.innerHTML = `<th class="py-1 px-4">No</th><th class="py-1 px-4">Jenis</th><th class="py-1 px-4">Nama Unit</th><th class="py-1 px-4">Wilayah</th><th class="py-1 px-4">Kecamatan</th><th class="py-1 px-4">${label} (m2)</th>`;
                
                let total = 0;
                let count = 0;

                let rowsHtml = '';
                data.forEach((d, i) => {
                    const fId = getFieldId(d.source, keywords);
                    const val = parseNum(d[fId]);
                    if (val > 0) { total += val; count++; }
                    
                    rowsHtml += `
                        <tr>
                            <td class="py-1 px-4 text-slate-700 text-xs">${i+1}</td>
                            <td class="py-1 px-4"><span class="text-[11px] font-black px-2 py-0.5 rounded bg-slate-100 text-slate-800">${window.toTitleCase(d.source)}</span></td>
                            <td class="py-1 px-4 font-bold text-slate-700">${window.toTitleCase(d.name)}</td>
                            <td class="py-1 px-4 text-xs font-medium">${window.toTitleCase(d.wilayah)}</td>
                            <td class="py-1 px-4 text-xs font-medium">${window.toTitleCase(d.kecamatan)}</td>
                            <td class="py-1 px-4 text-sm font-black text-blue-600">${val > 0 ? val.toLocaleString('id-ID') : '-'}</td>
                        </tr>
                    `;
                });
                body.innerHTML = rowsHtml;

                // Tiles removed per user request
            } else if (mode === 'LAYANAN') {
                head.innerHTML = '<th class="py-1 px-4">No</th><th class="py-1 px-4">Jenis</th><th class="py-1 px-4">Nama Unit</th><th class="py-1 px-4">Wilayah</th><th class="py-1 px-4">Profil Pelayanan / Jenis Unit</th>';
                let rowsHtml = '';
                data.forEach((d, i) => {
                    const fId = getFieldId(d.source, ['Layanan', 'Hari Layanan']);
                    const layanan = formatVal(d[fId]);
                    rowsHtml += `
                        <tr>
                            <td class="py-1 px-4 text-slate-700 text-xs">${i+1}</td>
                            <td class="py-1 px-4"><span class="text-[11px] font-black px-2 py-0.5 rounded bg-slate-100 text-slate-800">${window.toTitleCase(sanitize(d.source))}</span></td>
                            <td class="py-1 px-4 font-bold text-slate-700">${window.toTitleCase(sanitize(d.name))}</td>
                            <td class="py-1 px-4 text-xs font-medium">${window.toTitleCase(sanitize(d.wilayah))}</td>
                            <td class="py-1 px-4"><div class="text-[11px] font-bold text-slate-900 max-w-md bg-slate-50 p-1.5 rounded-lg border border-slate-100">${sanitize(layanan)}</div></td>
                        </tr>
                    `;
                });
                body.innerHTML = rowsHtml;

                tiles.innerHTML = `
                    <div class="query-summary-tile border-l-4 border-indigo-500 md:col-span-2">
                        <span class="text-[12px] font-black text-slate-700 uppercase tracking-widest">Total Unit Terdaftar</span>
                        <span class="text-2xl font-black text-indigo-600">${data.length} <span class="text-xs text-slate-700">Sarana Kesehatan</span></span>
                    </div>
                `;
            }
            
            window.refreshIcons();
        };

        // --- UNIT MANAGEMENT LOGIC ---
        window.openAddUnitModal = () => {
            const modal = document.getElementById('modal-unit');
            const form = document.getElementById('unit-form');
            form.reset();
            document.getElementById('u-id').value = '';
            document.getElementById('unit-modal-title').textContent = "Tambah User";
            modal.classList.remove('hidden');
            modal.classList.add('flex');
            window.refreshIcons();
        };

        window.closeUnitModal = () => {
            document.getElementById('modal-unit').classList.add('hidden');
        };

        window.editUnit = async (id) => {
            const modal = document.getElementById('modal-unit');
            const snap = await getDoc(doc(db, "pkm_units", id));
            if (!snap.exists()) return;

            const d = snap.data();
            document.getElementById('u-id').value = id;
            document.getElementById('u-name').value = d.name;
            document.getElementById('u-kode').value = d.kode_pkm || '';
            document.getElementById('u-kecamatan').value = d.kecamatan || '';
            document.getElementById('u-type').value = d.type || 'PUSKESMAS';
            document.getElementById('u-pass').value = d.password || '';

            document.getElementById('unit-modal-title').textContent = "Edit User";
            modal.classList.remove('hidden');
            modal.classList.add('flex');
            window.refreshIcons();
        };

        window.saveUnitData_v3 = async () => {
            const id = document.getElementById('u-id').value;
            const data = {
                name: document.getElementById('u-name').value,
                kode_pkm: document.getElementById('u-kode').value,
                kecamatan: document.getElementById('u-kecamatan').value,
                type: document.getElementById('u-type').value,
                password: document.getElementById('u-pass').value,
                updated_at: new Date()
            };

            try {
                if (id) {
                    window.invalidateCache(); await updateDoc(doc(db, "pkm_units", id), data);
                } else {
                    window.invalidateCache(); await addDoc(collection(db, "pkm_units"), { ...data, created_at: new Date() });
                }
                alert("Data Unit berhasil disimpan!");
                window.closeUnitModal();
                window.loadAdminData();
            } catch (e) { alert("Gagal Simpan Unit: " + e.message); }
        };

        window.deleteUnit = async (id) => {
            window.showCustomConfirm({
                title: "Hapus Unit",
                message: "Apakah Anda yakin ingin menghapus unit puskesmas ini? Seluruh data yang terkait mungkin akan terpengaruh.",
                color: 'rose',
                okText: "YA, HAPUS",
                onConfirm: async () => {
                    try {
                        window.invalidateCache(); await deleteDoc(doc(db, "pkm_units", id));
                        alert("Unit telah dihapus.");
                        window.loadAdminData();

                    } catch (e) {
                        alert("Gagal Hapus Unit: " + e.message);
                    }
                }
            });
        };

        // --- BULK DATA CENTER LOGIC ---
        window.initBulkTools = async () => {
            const btnArea = document.getElementById('bulk-template-btns');
            if (!btnArea) return;
            btnArea.innerHTML = '<p class="text-xs font-bold text-slate-700 animate-pulse">Menyiapkan Daftar Kelompok...</p>';

            try {
                // Fetch Groups from customFields
                const q = query(collection(db, "customFields"));
                const snap = await getDocs(q);
                let groups = new Set();
                snap.forEach(d => groups.add(d.data().targetGroup));

                let html = `
                <button onclick="generateCSVTemplate('master')" class="w-full flex items-center justify-between py-1.5 px-3 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-all shadow-md group">
                    <span class="text-[12px] font-black uppercase tracking-widest">Template Master Unit</span>
                    <i data-lucide="download" size="10" class="group-hover:translate-y-1 transition-all"></i>
                </button>
            `;

                Array.from(groups).sort().forEach(g => {
                    const icon = g.includes('GEDUNG') ? 'building' : (g.includes('PUSTU') ? 'map-pin' : 'activity');
                    html += `
                    <button onclick="generateCSVTemplate('group', '${g}')" class="w-full flex items-center justify-between py-1.5 px-3 rounded-lg border border-slate-200 text-slate-700 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-100 transition-all group">
                        <div class="flex items-center gap-2">
                            <i data-lucide="${icon}" size="10"></i>
                            <span class="text-[12px] font-bold uppercase tracking-wider">${g}</span>
                        </div>
                        <i data-lucide="download" size="10" class="group-hover:translate-y-1 transition-all opacity-40"></i>
                    </button>
                `;
                });

                btnArea.innerHTML = html;
                window.refreshIcons();
            } catch (e) {
                btnArea.innerHTML = `<p class="text-xs text-red-500 font-bold">Error: ${e.message}</p>`;
            }
        };

        window.generateCSVTemplate = async (type, groupName = '') => {
            try {
                let columns = [];
                let rows = [];
                let filename = "";

                if (type === 'master') {
                    filename = "TEMPLATE_MASTER_UNIT.csv";
                    columns = ["Nama Puskesmas", "Kode Puskesmas", "Wilayah", "Kecamatan", "Password", "Sort Order"];
                    const snap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                    snap.forEach(d => {
                        const u = d.data();
                        rows.push([u.name, u.kode_pkm || '', u.wilayah || '', u.kecamatan || '', u.password || '', u.sortOrder || '']);
                    });
                } else {
                    filename = `TEMPLATE_${groupName.replace(/ /g, '_')}.csv`;
                    const isPustu = groupName.toUpperCase() === 'PUSTU';

                    if (isPustu) {
                        // Match user's specific Excel column names
                        columns = ["PUSKESMAS", "NAMA PUSTU", "TITIK KOORDINAT", "ALAMAT", "WIL KERJA", "JUMLAH PENDUDUK", "HARI LAYANAN", "RATA-RATA PASIEN/MG", "LUAS LAHAN", "STATUS LAHAN", "LOKASI PUSTU", "LUAS BANGUNAN", "KONDISI BANGUNAN", "TAHUN DIBANGUN/DIREVIT", "TAHUN DIREHABILITASI", "FOTO 1", "FOTO 2", "FOTO 3", "FOTO 4", "FOTO 5"];
                    } else {
                        columns = ["Nama Puskesmas"];
                    }

                    // Get fields for this group
                    const qFields = query(collection(db, "customFields"), where("targetGroup", "==", groupName));
                    const fSnap = await getDocs(qFields);
                    let fieldIds = [];
                    let fieldDocs = [];
                    fSnap.forEach(f => fieldDocs.push({ id: f.id, ...f.data() }));

                    // Sort in memory to avoid Firestore Index requirement
                    fieldDocs.sort((a, b) => (a.order || 99) - (b.order || 99));

                    if (!isPustu) {
                        fieldDocs.forEach(f => {
                            columns.push(`${f.label} [${f.type}]`);
                            fieldIds.push(f.id);
                        });
                    } else {
                        // For Pustu, we still need the fieldIds in the correct order to match the rows
                        // The user's Excel headers already match our default Pustu fields in order
                        fieldDocs.forEach(f => {
                            fieldIds.push(f.id);
                        });
                    }

                    // Add existing units/pustus to help filling
                    const uSnap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                    const allUnits = [];
                    uSnap.forEach(d => allUnits.push({ id: d.id, ...d.data() }));

                    if (isPustu) {
                        const pSnap = await cachedGetDocs(collection(db, "dataInputPustu"), "dataInputPustu");
                        pSnap.forEach(d => {
                            const p = d.data();
                            const induk = allUnits.find(u => u.id === p.parentIndukId);
                            if (induk) {
                                let rowArr = [induk.name, p.pustuId];
                                fieldIds.forEach(fid => rowArr.push((p.nilaiField || {})[fid] || ''));
                                rows.push(rowArr);
                            }
                        });
                    } else {
                        allUnits.forEach(u => {
                            let rowArr = [u.name];
                            fieldIds.forEach(fid => rowArr.push(u[fid] || ''));
                            rows.push(rowArr);
                        });
                    }
                }

                // Create CSV String with UTF-8 BOM for Excel compatibility
                const csvHeader = columns.join(',');
                const csvRows = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
                const csvContent = "\uFEFF" + csvHeader + '\r\n' + csvRows;

                const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
                const link = document.createElement("a");
                const url = URL.createObjectURL(blob);
                link.setAttribute("href", url);
                link.setAttribute("download", filename);
                link.style.visibility = 'hidden';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            } catch (e) {
                alert("Gagal membuat template: " + e.message);
            }
        };

        window.handleBulkImport = async (input) => {
            const file = input.files[0];
            if (!file) return;

            const status = document.getElementById('bulk-import-status');
            status.classList.remove('hidden');
            status.innerHTML = `> Membuka berkas: ${file.name}\n`;

            const reader = new FileReader();
            reader.onload = async (e) => {
                const text = e.target.result;
                await processBulkCSV(text, file.name);
                input.value = ''; // Reset input
            };
            reader.readAsText(file);
        };

        const logBulk = (msg, type = 'info') => {
            const status = document.getElementById('bulk-import-status');
            const color = type === 'error' ? 'text-rose-400' : (type === 'success' ? 'text-emerald-400' : 'text-slate-300');
            status.innerHTML += `<span class="${color}">> ${msg}</span>\n`;
            status.scrollTop = status.scrollHeight;
        };

        window.convertGDriveLink = (url) => {
            if (!url || typeof url !== 'string') return url || "";
            if (url.includes('drive.google.com')) {
                const match = url.match(/\/d\/([^/?]+)/) || url.match(/[?&]id=([^&?]+)/);
                if (match && match[1]) {
                    // Use standard thumbnail format for better reliability and performance
                    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1000`;
                }
            }
            return url;
        };

        async function processBulkCSV(text, filename) {
            logBulk("Mulai memproses CSV...");
            const cleanText = text.replace(/^\uFEFF/, '');

            // Standard CSV Parser (Multiline & Quote Aware)
            const parseCSV = (csv) => {
                const rows = [];
                let row = [];
                let cell = "";
                let inQuotes = false;
                const firstLine = csv.split('\n')[0] || "";
                const countComma = (firstLine.match(/,/g) || []).length;
                const countSemi = (firstLine.match(/;/g) || []).length;
                const delimiter = countSemi > countComma ? ';' : ',';
                logBulk(`Deteksi pemisah: [${delimiter}]`, "info");

                for (let i = 0; i < csv.length; i++) {
                    const char = csv[i];
                    const next = csv[i + 1];

                    if (char === '"') {
                        if (inQuotes && next === '"') { // Double quote escape
                            cell += '"'; i++;
                        } else {
                            inQuotes = !inQuotes;
                        }
                    } else if (char === delimiter && !inQuotes) {
                        row.push(cell.trim());
                        cell = "";
                    } else if ((char === '\r' || char === '\n') && !inQuotes) {
                        if (char === '\r' && next === '\n') i++;
                        row.push(cell.trim());
                        if (row.length > 0 && row.some(c => c !== "")) rows.push(row);
                        row = [];
                        cell = "";
                    } else {
                        cell += char;
                    }
                }
                if (row.length > 0 || cell !== "") {
                    row.push(cell.trim());
                    rows.push(row);
                }
                return rows;
            };

            const allRows = parseCSV(cleanText);
            if (allRows.length < 2) return logBulk("Gagal: CSV kosong atau tidak valid.", "error");

            const headers = allRows[0];
            const dataRows = allRows.slice(1);

            // Mapping Custom Fields
            logBulk("Sinkronisasi definisi kolom...");
            const fSnap = await cachedGetDocs(collection(db, "customFields"), "customFields");
            const fieldMap = {};
            const fieldGroupMap = {};
            fSnap.forEach(d => {
                const f = d.data();
                const keyWithType = `${f.label} [${f.type}]`.trim().toUpperCase();
                const keyLabelOnly = f.label.trim().toUpperCase();
                fieldMap[keyWithType] = d.id;
                if (!fieldMap[keyLabelOnly]) fieldMap[keyLabelOnly] = d.id;
                fieldGroupMap[d.id] = f.targetGroup;
            });

            // Mapping Unit Puskesmas (with flexible names)
            logBulk("Sinkronisasi ID Puskesmas...");
            const uSnap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
            const pkmMap = {};
            uSnap.forEach(d => {
                const dbName = d.data().name;
                pkmMap[window.cleanPkmName(dbName)] = d.id;
            });

            let ok = 0, fail = 0;
            const isMaster = filename.toUpperCase().includes('MASTER');
            const isPustu = filename.toUpperCase().includes('PUSTU');

            // Primary Collection Reference for Units
            const unitsColRef = collection(db, "pkm_units");
            const pustuColRef = collection(db, "dataInputPustu");

            for (const row of dataRows) {
                try {
                    const primaryName = String(row[0] || "").trim();
                    if (!primaryName) continue;

                    if (isMaster) {
                        const [name, kode, wilayah, kecamatan, pass, sort] = row;
                        const masterData = {
                            name: name || primaryName,
                            kode_pkm: kode || "",
                            wilayah: (wilayah || "").toUpperCase(),
                            kecamatan: kecamatan || "",
                            password: pass || "",
                            sortOrder: parseInt(sort) || 1,
                            updated_at: new Date()
                        };
                        const existingId = pkmMap[primaryName.toUpperCase()];
                        if (existingId) {
                            window.invalidateCache(); await updateDoc(doc(unitsColRef, existingId), masterData);
                            logBulk(`Update Master: ${primaryName}`, "success");
                        } else {
                            window.invalidateCache(); await addDoc(unitsColRef, { ...masterData, created_at: new Date() });
                            logBulk(`Tambah Master: ${primaryName}`, "success");
                        }
                    } else if (isPustu) {
                        const indukName = primaryName;
                        const pustuName = String(row[1] || "").trim();
                        const indukId = pkmMap[window.cleanPkmName(indukName)];
                        if (!indukId) {
                            logBulk(`Gagal: Induk "${indukName}" tidak ditemukan`, "error");
                            fail++; continue;
                        }

                        const pFields = {};
                        for (let i = 2; i < headers.length; i++) {
                            let header = headers[i].trim().toUpperCase();
                            // Manual Mapping for Pustu Aliases from User Excel
                            if (header === "WIL KERJA") header = "WILAYAH KERJA";
                            if (header === "RATA-RATA PASIEN/MG") header = "RATA-RATA PASIEN/MINGGU";
                            
                            const fieldId = fieldMap[header];
                            if (fieldId) pFields[fieldId] = row[i] === "#N/A" ? "" : (row[i] || "");
                        }

                        // Search Pustu Doc
                        const q = query(pustuColRef, where("parentIndukId", "==", indukId), where("pustuId", "==", pustuName));
                        const qSnap = await getDocs(q);
                        if (!qSnap.empty) {
                            window.invalidateCache(); await updateDoc(doc(pustuColRef, qSnap.docs[0].id), { nilaiField: pFields, lastUpdate: new Date() });
                            logBulk(`Update Pustu: ${pustuName}`, "success");
                        } else {
                            window.invalidateCache(); await addDoc(pustuColRef, { pustuId: pustuName, parentIndukId: indukId, nilaiField: pFields, lastUpdate: new Date() });
                            logBulk(`Tambah Pustu: ${pustuName}`, "success");
                        }
                        // Auto-enable Pustu flag on Induk
                        window.invalidateCache(); await updateDoc(doc(unitsColRef, indukId), { has_pustu: true });
                    } else {
                        const targetId = pkmMap[window.cleanPkmName(primaryName)];
                        if (!targetId) {
                            logBulk(`Gagal: Puskesmas "${primaryName}" tidak ditemukan`, "error");
                            fail++; continue;
                        }

                        const updateObj = { updated_at: new Date() };
                        let fieldCount = 0;
                        for (let i = 1; i < headers.length; i++) {
                            const cleanHeader = headers[i].trim().toUpperCase();
                            const fieldId = fieldMap[cleanHeader];
                            if (fieldId) {
                                let val = row[i];
                                if (val === "#N/A") val = "";
                                if (val && val.includes('drive.google.com')) val = convertGDriveLink(val);
                                updateObj[fieldId] = val || "";
                                fieldCount++;

                                // Auto-Enable Visibility based on data presence
                                if (val && String(val).trim() !== "" && String(val).toLowerCase() !== 'null') {
                                    const groupRaw = fieldGroupMap[fieldId];
                                    const group = groupRaw ? groupRaw.trim().toUpperCase() : "";
                                    if (group === "GEDUNG KEDUA") updateObj.has_gedung2 = true;
                                    else if (group === "GEDUNG KETIGA") updateObj.has_gedung3 = true;
                                    else if (group === "GEDUNG KEEMPAT") updateObj.has_gedung4 = true;
                                    else if (group === "PUSTU") updateObj.has_pustu = true;
                                }
                            }
                        }

                        if (fieldCount === 0) {
                            logBulk(`Peringatan: Tidak ada kolom data yang cocok di baris ${primaryName}. Periksa header CSV Anda.`, "error");
                        }

                        // SECURE DOC REFERENCE: Using 2-segment approach via Collection Reference
                        const finalDocRef = doc(unitsColRef, targetId);
                        window.invalidateCache(); await updateDoc(finalDocRef, updateObj);
                        logBulk(`Sinkron: ${primaryName} (${fieldCount} kolom ok)`, "success");
                    }
                    ok++;
                } catch (e) {
                    console.error("Bulk Error Row:", e);
                    logBulk(`Error pada "${row[0]}": ${e.message}`, "error");
                    fail++;
                }
            }

            logBulk(`--- PROSES SELESAI ---`, ok > 0 ? "success" : "info");
            logBulk(`Berhasil: ${ok} | Gagal: ${fail}`, ok > 0 ? "success" : "error");
            if (ok > 0) {
                alert(`Selesai: ${ok} data telah diperbarui.`);
                window.loadAdminData();
            }
        }

        window.showSubSection = (id) => {
            localStorage.setItem('active_subadmin_section', id);
            
            // Hide all sub-sections
            document.querySelectorAll('.sub-section').forEach(s => {
                s.classList.add('hidden');
                s.style.display = 'none'; // Fallback for transition
            });
            
            // Show target
            const target = document.getElementById('sub-section-' + id);
            if (target) {
                target.classList.remove('hidden');
                target.style.display = 'block';
            }

            // Update Tab Buttons
            document.querySelectorAll('.sub-tab-btn').forEach(btn => {
                btn.classList.remove('active');
            });
            const activeBtn = document.getElementById('tab-' + id);
            if (activeBtn) activeBtn.classList.add('active');
            
            window.refreshIcons();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        };

        // CLEAR ALL PUSKESMAS DATA (Safe Chunked Mode - 500 docs limit)
        window.clearPuskesmasData = async () => {
            if (!(await window.showConfirm("PERINGATAN: Anda akan menghapus SELURUH data Puskesmas secara massal. Lanjutkan?"))) return;

            try {
                const snap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                if (snap.empty) {
                    alert("Database sudah kosong.");
                    return;
                }

                const docs = snap.docs;
                const total = docs.length;
                let deletedCount = 0;

                // Process in chunks of 500 (Firestore limit)
                for (let i = 0; i < total; i += 500) {
                    const chunk = docs.slice(i, i + 500);
                    const batch = writeBatch(db);
                    chunk.forEach(d => batch.delete(d.ref));
                    await batch.commit();
                    deletedCount += chunk.length;
                    console.log(`[Database] Batch deleted: ${deletedCount}/${total}`);
                }

                alert(`Selesai! ${deletedCount} data Puskesmas telah dikosongkan secara bersih.`);
                window.loadAdminData();
            } catch (e) {
                alert("Gagal mengosongkan data: " + e.message);
                console.error(e);
            }
        };

        // SEED DATA 101 PUSKESMAS (Turbo Batch Mode + Pwd + Codes)
        window.seedPuskesmasData = async () => {
            const pkmCodes = [
                "1000130489", "1000130142", "1000129961", "1000129856", "1000130154", "1000130116", "1000130051", "1000129741", "1000130049", "1000130075",
                "1000130257", "1000129703", "1000129650", "1000129791", "1000130312", "1000130037", "1000129894", "1000130453", "1000130104", "1000130295",
                "1000130491", "1000130441", "1000130128", "1000130465", "1000130386", "1000129832", "1000130063", "1000129695", "1000129683", "1000130289",
                "1000130207", "1000129868", "1000130013", "1000130350", "1000130221", "1000130338", "1000130300", "1000130438", "1000130427", "1000129985",
                "1000129645", "1000130398", "1000130508", "1000129715", "1000129785", "1000129882", "1000129689", "1000130130", "1000129874", "1000129823",
                "1000130271", "1000130233", "1000129862", "1000129777", "1000130324", "1000130001", "1000129835", "1000130477", "1000129636", "1000129633",
                "1000129671", "1000130348", "1000129753", "1000130087", "1000129809", "1000130178", "1000129947", "1000129624", "1000129820", "1000130520",
                "1000130283", "1000130219", "1000129789", "1000129973", "1000129808", "1000129898", "1000129818", "1000129844", "1000130160", "1000130192",
                "1000129727", "1000130245", "1000130099", "1000130403", "1000129685", "1000130415", "1000129911", "1000129612", "1000130185", "1000129997",
                "1000129600", "1000129648", "1000129959", "1000129870", "1000129621", "1000129557", "1000130025", "1000130374", "1000129739", "1000130362", "1000130518"
            ];
            const dataMaster = [
                // CIAWI (Already in row order from image)
                { n: "Ciawi", w: "CIAWI", k: "CIAWI" }, { n: "Cibulan", w: "CIAWI", k: "CISARUA" }, { n: "Ciburayut", w: "CIAWI", k: "CIGOMBONG" },
                { n: "Sirnagalih", w: "CIAWI", k: "TAMANSARI" }, { n: "Sukaharja", w: "CIAWI", k: "CIJERUK" }, { n: "Banjarsari", w: "CIAWI", k: "CIAWI" },
                { n: "Cijeruk", w: "CIAWI", k: "CIJERUK" }, { n: "Ciomas", w: "CIAWI", k: "CIOMAS" }, { n: "Citapen", w: "CIAWI", k: "CIAWI" },
                { n: "Cangkurawok", w: "CIAWI", k: "DRAMAGA" }, { n: "Purwasari", w: "CIAWI", k: "DRAMAGA" }, { n: "Cigombong", w: "CIAWI", k: "CIGOMBONG" },
                { n: "Dramaga", w: "CIAWI", k: "DRAMAGA" }, { n: "Caringin", w: "CIAWI", k: "CARINGIN" }, { n: "Ciapus", w: "CIAWI", k: "CIOMAS" },
                { n: "Tamansari", w: "CIAWI", k: "TAMANSARI" }, { n: "Kampung manggis", w: "CIAWI", k: "DRAMAGA" }, { n: "Sukaresmi", w: "CIAWI", k: "TAMANSARI" },
                { n: "Laladon", w: "CIAWI", k: "CIOMAS" }, { n: "Cinagara", w: "CIAWI", k: "CARINGIN" }, { n: "Kota Batu", w: "CIAWI", k: "CIOMAS" },
                { n: "Sukamanah", w: "CIAWI", k: "MEGAMENDUNG" }, { n: "Megamendung", w: "CIAWI", k: "CIAWI" }, { n: "Ciderum", w: "CIAWI", k: "CARINGIN" },
                { n: "Cisarua", w: "CIAWI", k: "CISARUA" },
                // CIBINONG
                { n: "Bojong Nangka", w: "CIBINONG", k: "GUNUNG PUTRI" }, { n: "Cibinong", w: "CIBINONG", k: "CIBINONG" }, { n: "Sukaraja", w: "CIBINONG", k: "SUKARAJA" },
                { n: "Citeureup", w: "CIBINONG", k: "CITEUREUP" }, { n: "Cijayanti", w: "CIBINONG", k: "BABAKAN MADANG" }, { n: "Karadenan", w: "CIBINONG", k: "CIBINONG" },
                { n: "Cimandala", w: "CIBINONG", k: "SUKARAJA" }, { n: "Kranggan", w: "CIBINONG", k: "GUNUNG PUTRI" }, { n: "Leuwinutug", w: "CIBINONG", k: "CITEUREUP" },
                { n: "Sentul", w: "CIBINONG", k: "BABAKAN MADANG" }, { n: "Pabuaran indah", w: "CIBINONG", k: "CIBINONG" }, { n: "Tajur", w: "CIBINONG", k: "CITEUREUP" },
                { n: "Ciangsana", w: "CIBINONG", k: "GUNUNG PUTRI" }, { n: "Babakan Madang", w: "CIBINONG", k: "BABAKAN MADANG" }, { n: "Cilebut", w: "CIBINONG", k: "SUKARAJA" },
                { n: "Gunung Putri", w: "CIBINONG", k: "GUNUNG PUTRI" }, { n: "Cirimekar", w: "CIBINONG", k: "CIBINONG" },
                // JASINGA
                { n: "Pasar Rebo", w: "JASINGA", k: "TENJO" }, { n: "Sukajaya", w: "JASINGA", k: "SUKAJAYA" }, { n: "Parung panjang", w: "JASINGA", k: "PARUNG PANJANG" },
                { n: "Jasinga", w: "JASINGA", k: "JASINGA" }, { n: "Nanggung", w: "JASINGA", k: "NANGGUNG" }, { n: "Lebakwangi", w: "JASINGA", k: "CIGUDEG" },
                { n: "Cigudeg", w: "JASINGA", k: "CIGUDEG" }, { n: "Dago", w: "JASINGA", k: "PARUNG PANJANG" }, { n: "Bunar", w: "JASINGA", k: "CIGUDEG" },
                { n: "Curug bitung", w: "JASINGA", k: "NANGGUNG" }, { n: "Bagoang", w: "JASINGA", k: "JASINGA" }, { n: "Tenjo", w: "JASINGA", k: "TENJO" },
                { n: "Curug", w: "JASINGA", k: "JASINGA" }, { n: "Kiara pandak", w: "JASINGA", k: "SUKAJAYA" },
                // JONGGOL
                { n: "Sukadamai", w: "JONGGOL", k: "SUKAMAKMUR" }, { n: "Klapanunggal", w: "JONGGOL", k: "KLAPANUNGGAL" }, { n: "Tanjungsari", w: "JONGGOL", k: "TANJUNGSARI" },
                { n: "Cileungsi", w: "JONGGOL", k: "CILEUNGSI" }, { n: "Cariu", w: "JONGGOL", k: "CARIU" }, { n: "Karyamekar", w: "JONGGOL", k: "CARIU" },
                { n: "Jonggol", w: "JONGGOL", k: "JONGGOL" }, { n: "Balekambang", w: "JONGGOL", k: "JONGGOL" }, { n: "Pasir angin", w: "JONGGOL", k: "CILEUNGSI" },
                { n: "Bojong", w: "JONGGOL", k: "KLAPANUNGGAL" }, { n: "Sukanegara", w: "JONGGOL", k: "JONGGOL" }, { n: "Sukamakmur", w: "JONGGOL", k: "SUKAMAKMUR" },
                { n: "Gandoang", w: "JONGGOL", k: "CILEUNGSI" },
                // LEUWILIANG
                { n: "Cicangkal", w: "LEUWILIANG", k: "RUMPIN" }, { n: "Gobang", w: "LEUWILIANG", k: "RUMPIN" }, { n: "Ciampea Udik", w: "LEUWILIANG", k: "CIAMPEA" },
                { n: "Rumpin", w: "LEUWILIANG", k: "RUMPIN" }, { n: "Leuwiliang", w: "LEUWILIANG", k: "LEUWILIANG" }, { n: "Leuwisadeng", w: "LEUWILIANG", k: "LEUWISADENG" },
                { n: "Ciampea", w: "LEUWILIANG", k: "CIAMPEA" }, { n: "Tenjolaya", w: "LEUWILIANG", k: "TENJOLAYA" }, { n: "Situ Udik", w: "LEUWILIANG", k: "CIBUNGBULANG" },
                { n: "Cihideung Udik", w: "LEUWILIANG", k: "CIAMPEA" }, { n: "Sadeng Pasar", w: "LEUWILIANG", k: "LEUWISADENG" }, { n: "Pamijahan", w: "LEUWILIANG", k: "PAMIJAHAN" },
                { n: "Cibening", w: "LEUWILIANG", k: "PAMIJAHAN" }, { n: "Ciasmara", w: "LEUWILIANG", k: "PAMIJAHAN" }, { n: "Pasir", w: "LEUWILIANG", k: "CIAMPEA" },
                { n: "Cibungbulang", w: "LEUWILIANG", k: "CIBUNGBULANG" }, { n: "Cijujung", w: "LEUWILIANG", k: "CIBUNGBULANG" }, { n: "Puraseda", w: "LEUWILIANG", k: "LEUWILIANG" },
                // PARUNG
                { n: "Parung", w: "PARUNG", k: "PARUNG" }, { n: "Raga jaya", w: "PARUNG", k: "BOJONG GEDE" }, { n: "Bojonggede", w: "PARUNG", k: "BOJONG GEDE" },
                { n: "Bantarjaya", w: "PARUNG", k: "RANCABUNGUR" }, { n: "Jampang", w: "PARUNG", k: "KEMANG" }, { n: "Cogreg", w: "PARUNG", k: "PARUNG" },
                { n: "Suliwer", w: "PARUNG", k: "GUNUNG SINDUR" }, { n: "Gunung Sindur", w: "PARUNG", k: "GUNUNG SINDUR" }, { n: "Ciseeng", w: "PARUNG", k: "CISEENG" },
                { n: "Kemuning", w: "PARUNG", k: "BOJONG GEDE" }, { n: "Cibeuteung Udik", w: "PARUNG", k: "CISEENG" }, { n: "Tajurhalang", w: "PARUNG", k: "TAJURHALANG" },
                { n: "Kemang", w: "PARUNG", k: "KEMANG" }, { n: "Rancabungur", w: "PARUNG", k: "RANCABUNGUR" }
            ];

            if (!(await window.showConfirm(`Mulai FINAL Sinkronisasi untuk ${dataMaster.length} Puskesmas (Lengkap dengan Kode & Password)?`))) return;

            try {
                // Urutan Wilayah
                const wilayahOrder = { "CIAWI": 1, "CIBINONG": 2, "JASINGA": 3, "JONGGOL": 4, "LEUWILIANG": 5, "PARUNG": 6 };

                // Sort dataMaster (Priority: Wilayah Order -> Kecamatan A-Z -> Name A-Z)
                dataMaster.sort((a, b) => {
                    const wA = wilayahOrder[a.w] || 99;
                    const wB = wilayahOrder[b.w] || 99;
                    if (wA !== wB) return wA - wB;
                    if (a.k < b.k) return -1;
                    if (a.k > b.k) return 1;
                    if (a.n < b.n) return -1;
                    if (a.n > b.n) return 1;
                    return 0;
                });

                const currentSnap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                const existingMap = new Map();
                currentSnap.forEach(d => {
                    const nameKey = d.data().name.trim().toLowerCase();
                    existingMap.set(nameKey, { id: d.id, ...d.data() });
                });

                const batch = writeBatch(db);
                let addedCount = 0;
                let updatedCount = 0;

                for (let i = 0; i < dataMaster.length; i++) {
                    const item = dataMaster[i];
                    const fullName = item.n.startsWith("Puskesmas") ? item.n : "Puskesmas " + item.n;
                    const nameKey = fullName.trim().toLowerCase();

                    // Programmatic code & password based on final sorted index
                    const pkmCode = pkmCodes[i] || ("PKM" + (i + 1).toString().padStart(3, '0'));
                    const pkmPass = "Pkm_" + (i + 1).toString().padStart(3, '0');

                    const meta = {
                        name: fullName,
                        type: "PUSKESMAS",
                        wilayah: item.w,
                        kecamatan: item.k,
                        kode_pkm: pkmCode,
                        password: pkmPass,
                        sortOrder: i + 1,
                        updated_at: new Date()
                    };

                    if (existingMap.has(nameKey)) {
                        batch.update(doc(db, "pkm_units", existingMap.get(nameKey).id), meta);
                        updatedCount++;
                    } else {
                        const newRef = doc(collection(db, "pkm_units"));
                        batch.set(newRef, { ...meta, created_at: new Date() });
                        addedCount++;
                    }
                }

                await batch.commit();
                alert(`SINKRONISASI FINAL BERHASIL!\n\n- ${addedCount} Baru, ${updatedCount} Diupdate.\n- Kode PKM & Password (Pkm_001 s/d Pkm_101) telah diaktifkan.`);
                window.loadAdminData();
            } catch (e) {
                alert("Gagal Sinkronisasi Final: " + e.message);
                console.error(e);
            }
        };

        // DASHBOARD DATA FETCHING
        window.GLOBAL_STATS_DATA = {
            bak: 0, rr: 0, rb: 0,
            pkm: 0, pst: 0,
            apbd: 0, dak: 0, blud: 0, lain: 0
        };

        async function updateGlobalStats() {
            try {
                const unitsSnap = await cachedGetDocs(collection(db, "pkm_units"), "pkm_units");
                const pustuSnap = await cachedGetDocs(collection(db, "dataInputPustu"), "dataInputPustu");
                
                let totalPkm = 0;
                let totalPst = pustuSnap.size;
                let totalBangunan = unitsSnap.size + totalPst;
                let totalDamage = 0;
                let totalLegal = 0;

                // Stats for charts
                const stats = {
                    bak: 0, rr: 0, rb: 0,
                    pkm: 0, pst: totalPst,
                    apbd: 0, dak: 0, blud: 0, lain: 0
                };

                unitsSnap.forEach(d => {
                    const u = d.data();
                    if (u.type === 'PUSKESMAS') {
                        totalPkm++;
                        stats.pkm++;
                    }
                    
                    // Kondisi
                    const k = String(u.kondisi_bangunan || '').toUpperCase();
                    if (k.includes('BAIK')) stats.bak++;
                    else if (k.includes('RUSAK BERAT') || k === 'RB') stats.rb++;
                    else if (k.includes('RUSAK') || k === 'RR') stats.rr++;

                    if (u.kondisi_bangunan === 'Rusak Berat' || u.kerusakan_aktif) totalDamage++;
                    if (u.slf_url || u.pbg_url) totalLegal++;

                    // Sumber Anggaran (Estimation if available in custom fields)
                    // This part can be refined further if there's a specific field ID
                });

                window.GLOBAL_STATS_DATA = stats;

                const elPkm = document.getElementById('stat-total-pkm');
                const elBng = document.getElementById('stat-total-bangunan');
                const elDmg = document.getElementById('stat-total-damage');
                const elLgl = document.getElementById('stat-total-legal');
                if (elPkm) elPkm.textContent = totalPkm;
                if (elBng) elBng.textContent = totalBangunan;
                if (elDmg) elDmg.textContent = totalDamage;
                if (elLgl) elLgl.textContent = totalLegal;

                // Re-init charts with new data
                if (window.initDashboardChart) window.initDashboardChart();
            } catch (e) { console.error("Stats Error:", e); }
        }

        // CHARTS
        let chartInstance = null;
        let distributionChartInstance = null;
        let budgetChartInstance = null;
        function initDashboardChart() {
            const s = window.GLOBAL_STATS_DATA;

            // Chart 1: Evolution (Historical - keeping placeholders as we don't have time-series yet, but updating current year)
            const canvas = document.getElementById('mainChart');
            if (canvas) {
                const ctx = canvas.getContext('2d');
                if (chartInstance) chartInstance.destroy();
                chartInstance = new Chart(ctx, {
                    type: 'line',
                    data: {
                        labels: ['2022', '2023', '2024', '2025', '2026'],
                        datasets: [
                            { label: 'Puskesmas', data: [85, 90, 95, 102, s.pkm], borderColor: '#E11D48', backgroundColor: 'rgba(225,29,72,0.06)', fill: true, tension: 0.4, borderWidth: 3, pointRadius: 5, pointBackgroundColor: '#fff', pointBorderColor: '#E11D48', pointBorderWidth: 2 },
                            { label: 'Pustu', data: [120, 135, 150, 165, s.pst], borderColor: '#94A3B8', backgroundColor: 'rgba(148,163,184,0.05)', fill: true, tension: 0.4, borderWidth: 3, pointRadius: 5, pointBackgroundColor: '#fff', pointBorderColor: '#94A3B8', pointBorderWidth: 2 }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                            y: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 10 } } },
                            x: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 10 } } }
                        }
                    }
                });
            }

            // Chart 2: Distribution
            const canvasDist = document.getElementById('distributionChart');
            if (canvasDist) {
                const ctxDist = canvasDist.getContext('2d');
                if (distributionChartInstance) distributionChartInstance.destroy();
                distributionChartInstance = new Chart(ctxDist, {
                    type: 'bar',
                    data: {
                        labels: ['BAIK', 'RUSAK RINGAN', 'RUSAK BERAT'],
                        datasets: [{
                            label: 'Kondisi Unit',
                            data: [s.bak, s.rr, s.rb],
                            backgroundColor: ['#10B981', '#F59E0B', '#E11D48'],
                            borderRadius: 8,
                            barThickness: 25
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                            y: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 10 } } },
                            x: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 10 } } }
                        }
                    }
                });
            }

            // Chart 3: Anggaran (Keeping percentages but scaling to real totals if available)
            const canvasBudget = document.getElementById('budgetChart');
            if (canvasBudget) {
                const ctxBudget = canvasBudget.getContext('2d');
                if (budgetChartInstance) budgetChartInstance.destroy();
                budgetChartInstance = new Chart(ctxBudget, {
                    type: 'doughnut',
                    data: {
                        labels: ['APBD', 'DAK', 'BLUD', 'LAIN'],
                        datasets: [{
                            data: [45, 30, 15, 10], // Placeholder remains for budget as it requires specific field mapping
                            backgroundColor: ['#3B82F6', '#F59E0B', '#10B981', '#94A3B8'],
                            borderWidth: 0
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '70%',
                        plugins: { 
                            legend: { 
                                position: 'bottom', 
                                labels: { boxWidth: 10, font: { size: 9, weight: 'bold' }, color: '#64748b' } 
                            } 
                        }
                    }
                });
            }
        }

        // ON LOAD
        window.onload = () => {
            console.log("[System] Window loaded.");
            // We let onAuthStateChanged handle the initial view
        };

        window.logout = () => {
            localStorage.removeItem('sub_admin_unit');
            localStorage.removeItem('public_user_session');
            localStorage.removeItem('public_target_unit');
            localStorage.removeItem('sarpras_session');
            localStorage.removeItem('pengawas_session');
            localStorage.removeItem('pengawas_project');
            localStorage.removeItem('pengawas_name');
            localStorage.removeItem('active_view'); // CLEAR STATE ON LOGOUT
            signOut(auth).then(() => {
                location.reload();
            }).catch(() => {
                location.reload();
            });
        };

        // Initial Auth State Tracker
        onAuthStateChanged(auth, async (user) => {
            console.log("[Auth] State changed. User:", user ? user.email : "Guest");
            try {
                // Priority 1: Check Local Sub-Admin Session
                const localUnitId = localStorage.getItem('sub_admin_unit');
                if (localUnitId && !user) {
                    const snapUnit = await getDoc(doc(db, "pkm_units", localUnitId));
                    if (snapUnit.exists()) {
                        // Re-verify logic: Check if a previous auth session flag exists
                        // To keep it non-intrusive, we re-verify document existence as minimum security
                        currentRole = 'sub_admin';
                        currentUnitId = localUnitId;
                        const elName = document.getElementById('nav-user-name');
                        const elRole = document.getElementById('nav-role-label');
                        if (elName) elName.textContent = "Updating Data: " + snapUnit.data().name;
                        if (elRole) elRole.textContent = "UPDATING DATA";
                        window.applyAccess();
                        const debug = document.getElementById('sys-ready');
                        if (debug) debug.classList.remove('hidden');
                        return;
                    } else {
                        // Dead session
                        localStorage.removeItem('sub_admin_unit');
                    }
                }

                // Priority 2: Check Local Publik Session
                if (localStorage.getItem('public_user_session') === 'true' && !user) {
                    // Check if we have additional metadata to cross-re-verify
                    currentRole = 'user';
                    const elName2 = document.getElementById('nav-user-name');
                    const elRole2 = document.getElementById('nav-role-label');
                    if (elName2) elName2.textContent = "Akses Lintas Sektor";
                    if (elRole2) elRole2.textContent = "Sektor Terkait";

                    const targetViewId = localStorage.getItem('public_target_unit');
                    if (targetViewId) {
                        currentUnitId = targetViewId;
                        window.applyAccess();
                        window.switchView('user');
                    } else {
                        window.applyAccess();
                    }
                    const debug = document.getElementById('sys-ready');
                    if (debug) debug.classList.remove('hidden');
                    return;
                }
                // Priority 3: Check Local Sarpras Session
                if (localStorage.getItem('sarpras_session') === 'true' && !user) {
                    currentRole = 'sarpras';
                    currentUnitId = localStorage.getItem('public_target_unit') || null;
                    const elName3 = document.getElementById('nav-user-name');
                    const elRole3 = document.getElementById('nav-role-label');
                    if (elName3) elName3.textContent = "Tim Kerja Sarpras";
                    if (elRole3) elRole3.textContent = "SARPRAS TEAM";
                    window.applyAccess();
                    const debug = document.getElementById('sys-ready');
                    if (debug) debug.classList.remove('hidden');
                    return;
                }

                // Priority 4: Check Local Pengawas Session
                if (localStorage.getItem('pengawas_session') === 'true' && !user) {
                    currentRole = 'pengawas';
                    currentUnitId = null;
                    
                    const savedProject = localStorage.getItem('pengawas_project');
                    const elName4 = document.getElementById('nav-user-name');
                    const elRole4 = document.getElementById('nav-role-label');
                    if (elName4) elName4.textContent = savedProject ? "Pengawas: " + savedProject : "Pengawas Konstruksi";
                    if (elRole4) elRole4.textContent = "FIELD SUPERVISOR";
                    
                    window.applyAccess();
                    const debug = document.getElementById('sys-ready');
                    if (debug) debug.classList.remove('hidden');
                    return;
                }

                if (user) {
                    // ... rest of logic for Admin
                    const userMeta = await getDoc(doc(db, "pkm_users", user.uid));
                    if (userMeta.exists()) {
                        const data = userMeta.data();
                        currentRole = data.role;
                        
                        // Fallback ke target public jika unitId utama tidak ada (untuk role seperti Admin)
                        currentUnitId = data.unitId || localStorage.getItem('public_target_unit');

                        let navName = "User";
                        if (currentRole === 'admin') navName = "Master Admin";
                        else if (currentUnitId) {
                            const snapUnit = await getDoc(doc(db, "pkm_units", currentUnitId));
                            if (snapUnit.exists()) navName = snapUnit.data().name;
                        }

                        const elName = document.getElementById('nav-user-name');
                        const elRole = document.getElementById('nav-role-label');
                        if (elName) elName.textContent = navName;
                        if (elRole) elRole.textContent = currentRole;

                        window.applyAccess();
                    } else if (user.email === "ganidollar@gmail.com") {
                        currentRole = 'admin';
                        currentUnitId = localStorage.getItem('public_target_unit') || null;
                        
                        const elName = document.getElementById('nav-user-name');
                        const elRole = document.getElementById('nav-role-label');
                        if (elName) elName.textContent = "Master Admin";
                        if (elRole) elRole.textContent = "admin";
                        window.applyAccess();
                    }
                } else {
                    currentRole = null;
                    currentUnitId = null;
                    const nav = document.getElementById('top-nav');
                    const login = document.getElementById('public-login-wrap');
                    if (nav) nav.classList.add('hidden');
                    if (login) login.classList.remove('hidden');
                    window.switchView('public');
                }
            } catch (err) {
                console.error("[Auth] Listener Error:", err);
                window.switchView('public');
            }
            const debug = document.getElementById('sys-ready');
            if (debug) debug.classList.remove('hidden');
        });

        // --- DOWNLOAD LAPORAN LOGIC ---
        let downloadUnitsCache = [];
        let downloadPustusCache = [];
        let currentDownloadCategory = 'PUSKESMAS';

        window.switchViewFromDownloadLaporan = () => {
            if (currentRole === 'sub_admin') {
                window.switchView('user');
            } else {
                window.switchView('sarpras');
            }
        };

        window.openDownloadLaporanForCurrentUnit = async () => {
            const uid = currentUnitId || localStorage.getItem('sub_admin_unit');
            if (!uid) {
                alert("Unit puskesmas tidak terdeteksi.");
                return;
            }

            // Determine active subview (context)
            const activeSubview = localStorage.getItem('active_public_subview') || 'induk';
            
            if (activeSubview === 'induk') {
                // Generate for Induk
                await window.handleGenerateReport(uid, 'PUSKESMAS');
            } else {
                // Generate for specific Pustu
                await window.handleGenerateReport(activeSubview, 'PUSTU');
            }
        };

        window.initDownloadData = async () => {
            try {
                // Fetch Puskesmas
                const uSnap = await getDocs(query(collection(db, "pkm_units"), where("type", "==", "PUSKESMAS")));
                downloadUnitsCache = [];
                uSnap.forEach(d => downloadUnitsCache.push({ id: d.id, ...d.data() }));
                downloadUnitsCache.sort((a,b) => a.name.localeCompare(b.name));

                // Fetch Pustu
                const pSnap = await cachedGetDocs(collection(db, "dataInputPustu"), "dataInputPustu");
                downloadPustusCache = [];
                pSnap.forEach(d => downloadPustusCache.push({ id: d.id, ...d.data() }));
                downloadPustusCache.sort((a,b) => (a.pustuId || "").localeCompare(b.pustuId || ""));

                // Initialize default category
                window.setDownloadCategory('PUSKESMAS');

                let prefillId = null;
                try {
                    prefillId = sessionStorage.getItem('pdf_prefill_puskesmas');
                    if (prefillId) sessionStorage.removeItem('pdf_prefill_puskesmas');
                } catch (e) { /* ignore */ }
                if (prefillId) {
                    const sel = document.getElementById('download-unit-select');
                    if (sel && [...sel.options].some(o => o.value === prefillId)) {
                        sel.value = prefillId;
                    }
                }
            } catch (e) {
                console.error("Gagal memuat data download:", e);
            }
        };

        // Helper to automatically crop "empty junk" (black/void) from top of photos
        window.analyzeAndCropImage = async (dataUrl) => {
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    canvas.width = img.width;
                    canvas.height = img.height;
                    ctx.drawImage(img, 0, 0);

                        try {
                            const imageData = ctx.getImageData(0, 0, img.width, img.height);
                            const data = imageData.data;
                            let firstDetailRow = 0;

                            const sampleWidth = Math.floor(img.width * 0.8);
                            const startX = Math.floor(img.width * 0.1);

                            // Get reference brightness of the very first row (the presumed junk)
                            let refBrightness = 0;
                            for (let x = startX; x < startX + sampleWidth; x += 10) {
                                const idx = (startX) * 4;
                                refBrightness += (data[idx] + data[idx+1] + data[idx+2]) / 3;
                            }
                            refBrightness /= (sampleWidth / 10);

                            for (let y = 0; y < Math.floor(img.height * 0.5); y++) {
                                let totalVar = 0;
                                let rowBrightness = 0;
                                let prevVal = -1;
                                for (let x = startX; x < startX + sampleWidth; x += 5) {
                                    const idx = (y * img.width + x) * 4;
                                    const brightness = (data[idx] + data[idx+1] + data[idx+2]) / 3;
                                    rowBrightness += brightness;
                                    if (prevVal !== -1) {
                                        totalVar += Math.abs(brightness - prevVal);
                                    }
                                    prevVal = brightness;
                                }

                                const avgRowBrightness = rowBrightness / (sampleWidth / 5);
                                const avgVar = totalVar / (sampleWidth / 5);

                                // CONSERVATIVE LOGIC:
                                // 1. If we see textured detail (avgVar > 5, was 15)
                                // 2. OR if brightness changes significantly from top (avgBrightness differs by > 15)
                                if (avgVar > 5 || Math.abs(avgRowBrightness - refBrightness) > 15) {
                                    firstDetailRow = y;
                                    break;
                                }
                            }

                            // If we found a significant crop area (at least 5% of height)
                            if (firstDetailRow > img.height * 0.05) {
                                // Extra safety: keep 15px margin to ensure we don't nip the roofline
                                const cropY = Math.max(0, firstDetailRow - 15);
                            const newHeight = img.height - cropY;

                            const cropCanvas = document.createElement('canvas');
                            cropCanvas.width = img.width;
                            cropCanvas.height = newHeight;
                            const cropCtx = cropCanvas.getContext('2d');
                            cropCtx.drawImage(img, 0, cropY, img.width, newHeight, 0, 0, img.width, newHeight);
                            resolve(cropCanvas.toDataURL('image/jpeg', 0.9));
                        } else {
                            resolve(dataUrl);
                        }
                    } catch (e) {
                        console.warn("Auto-crop failed:", e);
                        resolve(dataUrl);
                    }
                };
                img.onerror = () => resolve(dataUrl);
                img.src = dataUrl;
            });
        };

        window.imageUrlToDataURL = async (url) => {
            if (!url) return null;
            const tryConvert = (src) => {
                return new Promise((resolve) => {
                    const img = new Image();
                    img.crossOrigin = 'Anonymous';
                    img.onload = () => {
                        const canvas = document.createElement('canvas');
                        canvas.width = img.naturalWidth;
                        canvas.height = img.naturalHeight;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0);
                        try {
                            resolve(canvas.toDataURL('image/jpeg', 0.85));
                        } catch(e) { resolve(null); }
                    };
                    img.onerror = () => resolve(null);
                    img.src = src;
                    setTimeout(() => resolve(null), 8000);
                });
            };

            // Strategy: Try Relay first, then Fallback to original
            const relayUrl = `https://images.weserv.nl/?url=${encodeURIComponent(url)}&default=${encodeURIComponent(url)}`;
            let result = await tryConvert(relayUrl);
            if (!result) {
                console.warn("Relay failed, trying original URL for PDF image:", url);
                result = await tryConvert(url);
            }
            return result;
        };

        window.setDownloadCategory = (cat) => {
            currentDownloadCategory = cat;
            const area = document.getElementById('download-selection-area');
            const label = document.getElementById('download-select-label');
            const select = document.getElementById('download-unit-select');
            
            area.classList.remove('hidden');
            label.textContent = cat === 'PUSKESMAS' ? "Pilih Unit Puskesmas" : "Pilih Unit Pustu";
            
            // Toggle Button Styles
            const btnPpk = document.getElementById('btn-cat-puskesmas');
            const btnPst = document.getElementById('btn-cat-pustu');
            
            if (cat === 'PUSKESMAS') {
                btnPpk.classList.replace('border-slate-100', 'border-blue-500');
                btnPpk.classList.add('bg-blue-50/50');
                btnPst.classList.replace('border-emerald-500', 'border-slate-100');
                btnPst.classList.remove('bg-emerald-50/50');
            } else {
                btnPst.classList.replace('border-slate-100', 'border-emerald-500');
                btnPst.classList.add('bg-emerald-50/50');
                btnPpk.classList.replace('border-blue-500', 'border-slate-100');
                btnPpk.classList.remove('bg-blue-50/50');
            }

            // Populate Select
            select.innerHTML = '<option value="">-- Silakan Pilih Unit --</option>';
            const list = cat === 'PUSKESMAS' ? downloadUnitsCache : downloadPustusCache;
            list.forEach(item => {
                const opt = document.createElement('option');
                opt.value = item.id;
                if (cat === 'PUSKESMAS') {
                    opt.textContent = item.name;
                } else {
                    const parent = downloadUnitsCache.find(u => u.id === item.parentIndukId);
                    opt.textContent = `${item.pustuId} (${parent ? parent.name : 'Unknown'})`;
                }
                select.appendChild(opt);
            });
            window.refreshIcons();
        };

        window.handleGenerateReport = async (forcedId = null, forcedCategory = null) => {
            // Check if caches are ready
            if (downloadUnitsCache.length === 0) {
                console.log("Populating download cache for direct export...");
                const uSnap = await getDocs(query(collection(db, "pkm_units"), where("type", "==", "PUSKESMAS")));
                downloadUnitsCache = [];
                uSnap.forEach(d => downloadUnitsCache.push({ id: d.id, ...d.data() }));
                
                const pSnap = await cachedGetDocs(collection(db, "dataInputPustu"), "dataInputPustu");
                downloadPustusCache = [];
                pSnap.forEach(d => downloadPustusCache.push({ id: d.id, ...d.data() }));

                // Refresh dropdown UI if we are on the download page
                if (document.getElementById('view-download-laporan').style.display !== 'none') {
                    window.setDownloadCategory(downloadCategory);
                }
            }

            const downloadCategory = forcedCategory || currentDownloadCategory;
            const select = document.getElementById('download-unit-select');
            const id = forcedId || (select ? select.value : null);
            
            if (!id) return alert("Silakan pilih unit terlebih dahulu!");

            // Determine which button to show loading state on
            const btn = document.getElementById('btn-download-laporan-puskesmas') || document.getElementById('btn-do-download-pdf');
            const orig = btn ? btn.innerHTML : "Download Laporan";
            if (btn) {
                btn.innerHTML = '<i data-lucide="loader-2" class="animate-spin" size="18"></i> Memproses...';
                btn.disabled = true;
                window.refreshIcons();
            }

            try {
                // 1. Prepare Data
                const fieldsSnap = await cachedGetDocs(collection(db, "customFields"), "customFields");
                const allFields = [];
                fieldsSnap.forEach(d => allFields.push({ id: d.id, ...d.data() }));

                let targetData = null;
                let unitMeta = {};
                const groupAliases = {
                    "PROFIL PUSKESMAS": ["PROFIL PUSKESMAS", "PROFIL"],
                    "UPDATE DATA PERIZINAN": ["UPDATE DATA PERIZINAN", "PERIZINAN", "DATA PERIZINAN"]
                };

                const getCanonicalGroup = (g) => {
                    if (!g) return "";
                    const target = g.trim().toUpperCase();
                    for (const [canonical, aliases] of Object.entries(groupAliases)) {
                        if (aliases.includes(target)) return canonical;
                    }
                    return target;
                };

                let groupDefinitions = [
                    { title: "Profil & Lokasi", icon: "activity", group: "PROFIL PUSKESMAS" },
                    { title: "Perizinan & Legalitas", icon: "file-check", group: "UPDATE DATA PERIZINAN" },
                    { title: "Kondisi Gedung Utama", icon: "building-2", group: "GEDUNG INDUK / UTAMA" },
                    { title: "Kondisi Gedung Kedua", icon: "building", group: "GEDUNG KEDUA", condition: (d) => !!d.has_gedung2 },
                    { title: "Kondisi Gedung Ketiga", icon: "building", group: "GEDUNG KETIGA", condition: (d) => !!d.has_gedung3 },
                    { title: "Kondisi Gedung Keempat", icon: "building", group: "GEDUNG KEEMPAT", condition: (d) => !!d.has_gedung4 }
                ];

                if (downloadCategory === 'PUSKESMAS') {
                    const uData = downloadUnitsCache.find(u => u.id === id);
                    if (!uData) throw new Error("Data Puskesmas tidak ditemukan di cache.");
                    targetData = uData;
                    unitMeta = {
                        name: uData.name,
                        type: "PUSKESMAS",
                        kode: uData.kode_pkm || "-",
                        wilayah: uData.wilayah || "-",
                        kecamatan: uData.kecamatan || "-"
                    };

                    // Robust Dynamic Building Titles Fix
                    groupDefinitions.forEach(def => {
                        if (def.group.startsWith("GEDUNG")) {
                            // Find field describing the name in this group
                            const nameIdx = allFields.find(f => {
                                const canonical = getCanonicalGroup(f.targetGroup);
                                return canonical === def.group && f.label.toLowerCase().includes("nama gedung");
                            });
                            if (nameIdx && targetData[nameIdx.id] && targetData[nameIdx.id].trim().length > 1) {
                                let bName = targetData[nameIdx.id].trim().toUpperCase();
                                if (!bName.startsWith("GEDUNG")) {
                                    bName = "GEDUNG " + bName;
                                }
                                def.title = bName;
                            }
                        }
                    });
                } else {
                    const pEntry = downloadPustusCache.find(p => p.id === id);
                    targetData = pEntry.nilaiField || {};
                    const parent = downloadUnitsCache.find(u => u.id === pEntry.parentIndukId);
                    const pTitle = (pEntry.pustuId || "Pustu").toUpperCase();
                    unitMeta = {
                        name: pTitle,
                        type: "PUSKESMAS PEMBANTU (PUSTU)",
                        parent: parent ? parent.name : "-",
                        wilayah: parent ? parent.wilayah : "-",
                        kecamatan: parent ? parent.kecamatan : "-",
                        kode: parent ? parent.kode_pkm : "-"
                    };
                    groupDefinitions = [{ title: "Rincian Sarana Pustu", icon: "map-pin", group: "PUSTU" }];
                }

                // 2. Base64 Image Processing (The Fix!)
                const allPhotoTasks = [];
                const photosToConvert = [];

                groupDefinitions.forEach(def => {
                    if (def.condition && !def.condition(targetData)) return;
                    const fInG = allFields.filter(f => getCanonicalGroup(f.targetGroup) === def.group);
                    fInG.forEach(f => {
                        const val = targetData[f.id];
                        if (f.type === 'file' && val && typeof val === 'string' && val.includes('http')) {
                            const rawUrl = window.convertGDriveLink(val);
                            photosToConvert.push({ fieldId: f.id, label: f.label, url: rawUrl });
                        }
                    });
                });

                // Batch conversion
                const convertedPhotos = {};
                if (photosToConvert.length > 0) {
                    btn.innerHTML = `<i data-lucide="loader-2" class="animate-spin" size="18"></i> Mengonversi ${photosToConvert.length} Foto...`;
                    window.refreshIcons();
                    await Promise.all(photosToConvert.map(async (p) => {
                        let b64 = await window.imageUrlToDataURL(p.url);
                        if (b64) {
                            // Disabled Auto-Crop based on user request to keep 100% original photos
                            // b64 = await window.analyzeAndCropImage(b64);
                            convertedPhotos[p.fieldId] = b64;
                        }
                    }));
                }

                // 3. Build Premium Template (F4 Standard)
                const container = document.createElement('div');
                container.style.width = '700px'; // Matching F4 content area roughly
                container.style.background = '#fff';
                container.className = 'premium-report-container';

                let html = `
                <style>
                    @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap');
                    .premium-report-container { font-family: 'Poppins', sans-serif; color: #1e293b; line-height: 1.3; padding-bottom: 30px; }
                    .report-header { border-bottom: 2px solid #e11d48; padding-bottom: 10px; margin-bottom: 15px; }
                    .report-badge { display: inline-block; background: #fff1f2; color: #e11d48; font-size: 7px; font-weight: 800; padding: 2px 8px; border-radius: 99px; margin-bottom: 5px; text-transform: uppercase; letter-spacing: 1px; }
                    .report-title { font-size: 18px; font-weight: 800; margin: 0; color: #0f172a; line-height: 1.1; }
                    
                    .meta-grid { display: grid; grid-template-cols: repeat(4, 1fr); gap: 10px; background: #0f172a; padding: 12px 18px; border-radius: 10px; color: white; margin-bottom: 20px; }
                    .meta-item { display: flex; flex-direction: column; gap: 1px; }
                    .meta-label { font-size: 6px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 1px; }
                    .meta-value { font-size: 9px; font-weight: 700; }

                    .section-group { margin-bottom: 25px; page-break-inside: auto; }
                    .section-header { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; page-break-after: avoid; }
                    .section-line { height: 1.5px; flex-grow: 1; background: #f1f5f9; }
                    .section-title { font-size: 11px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 1.5px; margin: 0; white-space: nowrap; border-left: 4px solid #e11d48; padding-left: 8px; }
                    
                    .data-item { page-break-inside: avoid; border-bottom: 1px solid #f1f5f9; padding-bottom: 6px; margin-bottom: 8px; width: 100%; word-wrap: break-word; overflow-wrap: break-word; }
                    .data-label { font-size: 7.5px; font-weight: 700; color: #64748b; text-transform: uppercase; margin-bottom: 2px; }
                    .data-value { font-size: 9.5px; font-weight: 600; color: #1e293b; line-height: 1.2; word-break: break-word; }

                    .report-footer { margin-top: 30px; padding-top: 15px; border-top: 1px dashed #e2e8f0; text-align: center; page-break-inside: avoid; }
                    .footer-text { font-size: 7.5px; color: #94a3b8; font-weight: 600; }
                </style>
                <!-- [FIXED] Removed duplicate closing style tag -->

                <div class="report-header">
                    <span class="report-badge">${unitMeta.type}</span>
                    <h1 class="report-title">${unitMeta.name}</h1>
                </div>

                <div class="meta-grid">
                    <div class="meta-item"><span class="meta-label">Kode Unit</span><span class="meta-value">${unitMeta.kode}</span></div>
                    <div class="meta-item"><span class="meta-label">Wilayah</span><span class="meta-value">${unitMeta.wilayah}</span></div>
                    <div class="meta-item"><span class="meta-label">Kecamatan</span><span class="meta-value">${unitMeta.kecamatan}</span></div>
                    <div class="meta-item"><span class="meta-label">Tgl. Laporan</span><span class="meta-value">${window.formatDateID(new Date().toISOString().split('T')[0])}</span></div>
                </div>
                `;

                groupDefinitions.forEach(def => {
                    if (def.condition && !def.condition(targetData)) return;
                    
                    const fInG = allFields.filter(f => getCanonicalGroup(f.targetGroup) === def.group).sort((a,b) => (a.order||99)-(b.order||99));
                    const visibleFieldsInCategory = fInG.filter(f => {
                        const val = targetData[f.id];
                        return !(val === undefined || val === null || String(val).trim() === '' || String(val).trim() === '-' || String(val).trim() === '.');
                    });

                    const textFields = visibleFieldsInCategory.filter(f => f.type !== 'file');
                    const photoFields = visibleFieldsInCategory.filter(f => f.type === 'file');

                    let rowsHtml = '';
                    for (let i = 0; i < textFields.length; i += 2) {
                        const f1 = textFields[i];
                        const f2 = textFields[i + 1];

                        const val1 = targetData[f1.id];
                        const cell1 = `<div class="data-item"><p class="data-label">${f1.label}</p><p class="data-value">${val1}</p></div>`;

                        let cell2 = '';
                        if (f2) {
                            const val2 = targetData[f2.id];
                            cell2 = `<div class="data-item"><p class="data-label">${f2.label}</p><p class="data-value">${val2}</p></div>`;
                        }

                        rowsHtml += `
                        <tr style="page-break-inside: avoid;">
                            <td style="width: 48%; vertical-align: top; padding: 0;">${cell1}</td>
                            <td style="width: 4%; padding: 0;"></td>
                            <td style="width: 48%; vertical-align: top; padding: 0;">${cell2}</td>
                        </tr>`;
                    }

                    let galleryRows = '';
                    for (let j = 0; j < photoFields.length; j += 3) {
                        let cells = '';
                        for (let k = 0; k < 3; k++) {
                            const pf = photoFields[j + k];
                            if (pf && convertedPhotos[pf.id]) {
                                // width="189" forces proportional scaling at exactly 5cm width
                                cells += `
                                <td style="width: 5.5cm; vertical-align: top; padding: 5px;">
                                    <div style="border: 1px solid #e2e8f0; border-radius: 4px; overflow: hidden; background: #fff; text-align: center;">
                                        <img src="${convertedPhotos[pf.id]}" width="189" style="width: 189px; display: block; margin: 0 auto;">
                                        <div style="padding: 4px; font-size: 6.5px; font-weight: 700; color: #64748b; background: #fff; border-top: 1px solid #f1f5f9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                                            ${pf.label}
                                        </div>
                                    </div>
                                </td>`;
                            } else {
                                cells += `<td style="width: 5.5cm;"></td>`;
                            }
                        }
                        galleryRows += `<tr style="page-break-inside: avoid !important;">${cells}</tr>`;
                    }

                    if (rowsHtml || galleryRows) {
                        let pageBreak = "";
                        // Profil and Perizinan don't force a page break (Density Optimiation)
                        if (def.group !== "PROFIL PUSKESMAS" && def.group !== "UPDATE DATA PERIZINAN") {
                            pageBreak = '<div style="page-break-before: always; height: 1px; width: 100%;"></div>';
                        }

                        html += `
                        ${pageBreak}
                        <div class="section-group">
                            <div class="section-header">
                                <h3 class="section-title">${def.title}</h3>
                                <div class="section-line"></div>
                            </div>
                            <table style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 5px;">
                                ${rowsHtml}
                            </table>
                            ${galleryRows ? `
                            <table style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 10px;">
                                ${galleryRows}
                            </table>` : ''}
                        </div>`;
                    }
                });

                html += `
                <div class="report-footer">
                    <p class="footer-text">Laporan Resmi SI-ABANG &bull; Dinas Kesehatan Kabupaten Bogor &bull; Kertas F4</p>
                </div>`;

                container.innerHTML = html;
                document.body.appendChild(container);

                // 4. Generate PDF (F4 Format: 215mm x 330mm)
                const opt = {
                    margin: [25, 25, 20, 20], // Top: 2.5, Left: 2.5, Bottom: 2, Right: 2 (in mm)
                    filename: `Report_F4_SIABANG_${unitMeta.name.replace(/\s+/g,'_')}.pdf`,
                    image: { type: 'jpeg', quality: 0.98 },
                    html2canvas: { scale: 2, useCORS: true, logging: false },
                    jsPDF: { unit: 'mm', format: [215, 330], orientation: 'portrait' },
                    pagebreak: { mode: 'css' }
                };

                // Added small delay to ensure images are fully rendered into the layout before capture
                setTimeout(async () => {
                    await html2pdf().from(container).set(opt).save();
                    if (container.parentNode) document.body.removeChild(container);
                    alert("Laporan premium berhasil diunduh.");
                }, 800);
            } catch (err) {
                console.error("PDF Generate Error:", err);
                alert("Gagal membuat laporan premium: " + err.message);
            } finally {
                btn.innerHTML = orig;
                btn.disabled = false;
                window.refreshIcons();
            }
        };

        // --- GAMBARAN UMUM SUMBERDAYA: admin double-click → edit (localStorage) ---
        window.SINERGI_STATS_STORAGE_KEY = 'sinergi_umum_stats_v1';
        window.SINERGI_STATS_KEYS = [
            'fac_rsud', 'fac_rspusat', 'fac_rsswasta', 'fac_labkes', 'fac_kurj', 'fac_psc119', 'fac_pustu', 'fac_klinik',
            'pkm_total', 'pkm_ri', 'pkm_dtp', 'pkm_poned', 'pkm_dtponed', 'pkm_nonri',
            'jkn_penduduk', 'jkn_peserta', 'jkn_non',
            'bpjs_fktp', 'bpjs_klinik_nonri', 'bpjs_nonri', 'bpjs_ri', 'bpjs_klinik_ri', 'bpjs_dr_umum', 'bpjs_dr_gigi'
        ];
        window.SINERGI_STATS_DEFAULTS = {
            fac_rsud: 4, fac_rspusat: 2, fac_rsswasta: 25, fac_labkes: 1, fac_kurj: 1, fac_psc119: 1, fac_pustu: 93, fac_klinik: 274,
            pkm_total: 101, pkm_ri: 37, pkm_dtp: 9, pkm_poned: 7, pkm_dtponed: 21, pkm_nonri: 64,
            jkn_penduduk: 5664537, jkn_peserta: 5450736, jkn_non: 213801,
            bpjs_fktp: 254, bpjs_klinik_nonri: 116, bpjs_nonri: 71, bpjs_ri: 30, bpjs_klinik_ri: 18, bpjs_dr_umum: 15, bpjs_dr_gigi: 4
        };
        window.formatSinergiInt = (n) => {
            const x = Math.round(Number(n) || 0);
            return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        };
        window.parseSinergiInput = (s) => {
            const t = String(s || '').replace(/\./g, '').replace(/\s/g, '').trim();
            if (!t) return 0;
            const n = parseFloat(t.replace(',', '.'));
            return isNaN(n) ? 0 : Math.round(n);
        };
        window.formatSinergiPct = (num, den) => {
            const d = Number(den);
            if (!d || d <= 0) return '(0,00%)';
            const p = (100 * Number(num)) / d;
            return '(' + p.toFixed(2).replace('.', ',') + '%)';
        };
        window.sinergiEscapeHtml = (s) => String(s || '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        window.getSinergiFullState = () => {
            const stats = { ...window.SINERGI_STATS_DEFAULTS };
            let customRows = [];
            const raw = localStorage.getItem(window.SINERGI_STATS_STORAGE_KEY);
            if (raw) {
                try {
                    const o = JSON.parse(raw);
                    window.SINERGI_STATS_KEYS.forEach(k => {
                        if (o[k] !== undefined && o[k] !== null && !isNaN(Number(o[k]))) stats[k] = Number(o[k]);
                    });
                    if (Array.isArray(o.custom_facility_rows)) {
                        customRows = o.custom_facility_rows
                            .filter(r => r && String(r.label || '').trim() !== '')
                            .map(r => ({
                                id: (r.id && String(r.id)) || ('c_m_' + Math.random().toString(36).slice(2, 11)),
                                label: String(r.label || '').trim(),
                                value: isNaN(Number(r.value)) ? 0 : Number(r.value),
                                suffix: (String(r.suffix || 'Unit').trim()) || 'Unit'
                            }));
                    }
                } catch (e) { /* keep defaults */ }
            }
            return { stats, customRows };
        };
        window.getMergedSinergiStats = () => window.getSinergiFullState().stats;
        window.collectSinergiCustomRowsFromEditor = () => {
            const wrap = document.getElementById('sinergi-custom-fields-editor');
            if (!wrap) return [];
            const out = [];
            wrap.querySelectorAll('.sinergi-custom-edit-row').forEach(row => {
                const label = (row.querySelector('.sinergi-cust-label') && row.querySelector('.sinergi-cust-label').value || '').trim();
                if (!label) return;
                let id = (row.querySelector('.sinergi-cust-id') && row.querySelector('.sinergi-cust-id').value || '').trim();
                if (!id || !/^c_[a-zA-Z0-9_-]+$/.test(id)) {
                    id = 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
                }
                const value = window.parseSinergiInput(row.querySelector('.sinergi-cust-val') && row.querySelector('.sinergi-cust-val').value);
                let suffix = (row.querySelector('.sinergi-cust-suffix') && row.querySelector('.sinergi-cust-suffix').value || '').trim();
                if (!suffix) suffix = 'Unit';
                out.push({ id, label, value, suffix });
            });
            return out;
        };
        window.sinergiRemoveCustomFieldRow = (btn) => {
            const row = btn && btn.closest('.sinergi-custom-edit-row');
            if (row) row.remove();
        };
        window.sinergiAppendCustomEditRow = (row) => {
            const wrap = document.getElementById('sinergi-custom-fields-editor');
            if (!wrap) return;
            const r = row || {};
            const id = (r.id && String(r.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)) || ('c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10));
            const div = document.createElement('div');
            div.className = 'sinergi-custom-edit-row flex flex-wrap gap-2 items-center border border-slate-200 rounded-xl p-2 bg-slate-50/80';
            const hid = document.createElement('input');
            hid.type = 'hidden';
            hid.className = 'sinergi-cust-id';
            hid.value = id;
            const inLabel = document.createElement('input');
            inLabel.type = 'text';
            inLabel.className = 'sinergi-cust-label flex-1 min-w-[140px] border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-700';
            inLabel.placeholder = 'Nama baris';
            inLabel.value = r.label || '';
            const inVal = document.createElement('input');
            inVal.type = 'text';
            inVal.className = 'sinergi-cust-val w-[4.5rem] border border-slate-200 rounded-lg px-2 py-1.5 text-right text-[11px] font-black';
            inVal.setAttribute('inputmode', 'numeric');
            inVal.placeholder = '0';
            if (r.value !== undefined && r.value !== null && r.value !== '') inVal.value = window.formatSinergiInt(r.value);
            const inSuf = document.createElement('input');
            inSuf.type = 'text';
            inSuf.className = 'sinergi-cust-suffix w-16 border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-bold';
            inSuf.placeholder = 'Unit';
            inSuf.value = r.suffix || '';
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'py-1.5 px-2.5 rounded-lg text-red-600 hover:bg-red-50 font-black text-sm leading-none shrink-0';
            del.title = 'Hapus baris';
            del.textContent = '×';
            del.addEventListener('click', () => window.sinergiRemoveCustomFieldRow(del));
            div.appendChild(hid);
            div.appendChild(inLabel);
            div.appendChild(inVal);
            div.appendChild(inSuf);
            div.appendChild(del);
            wrap.appendChild(div);
        };
        window.renderSinergiCustomFieldsEditor = (rows) => {
            const wrap = document.getElementById('sinergi-custom-fields-editor');
            if (!wrap) return;
            wrap.innerHTML = '';
            (rows || []).forEach(r => window.sinergiAppendCustomEditRow(r));
        };
        window.applySinergiStatsToDOM = () => {
            const { stats, customRows } = window.getSinergiFullState();
            const root = document.querySelector('[data-id="box-sinergi"]');
            if (!root) return;
            root.querySelectorAll('[data-sk]').forEach(el => {
                const k = el.getAttribute('data-sk');
                if (k && stats[k] !== undefined) el.textContent = window.formatSinergiInt(stats[k]);
            });
            const pctJkn = document.getElementById('sinergi-pct-jkn');
            const pctNon = document.getElementById('sinergi-pct-non');
            if (pctJkn) pctJkn.textContent = window.formatSinergiPct(stats.jkn_peserta, stats.jkn_penduduk);
            if (pctNon) pctNon.textContent = window.formatSinergiPct(stats.jkn_non, stats.jkn_penduduk);
            const mount = document.getElementById('sinergi-custom-facility-rows');
            if (mount) {
                mount.innerHTML = '';
                (customRows || []).forEach(row => {
                    const lab = window.sinergiEscapeHtml(row.label);
                    const suf = window.sinergiEscapeHtml(row.suffix || 'Unit');
                    const val = window.formatSinergiInt(row.value);
                    const line = document.createElement('div');
                    line.className = 'flex justify-between items-center border-l-2 border-slate-100 pl-2 py-0.5';
                    line.setAttribute('data-sinergi-custom-id', String(row.id).replace(/[^a-zA-Z0-9_-]/g, ''));
                    line.innerHTML = '<p class="text-[11px] font-bold text-slate-700 leading-none">' + window.toTitleCase(lab) + '</p>' +
                        '<p class="text-[11px] font-black text-slate-900"><span>' + val + '</span> <span class="text-[11px] text-slate-700 font-bold ml-1">' + window.toTitleCase(suf) + '</span></p>';
                    mount.appendChild(line);
                });
            }
        };
        window.openSinergiEditModal = () => {
            const modal = document.getElementById('sinergi-edit-modal');
            if (!modal) return;
            const { stats, customRows } = window.getSinergiFullState();
            window.SINERGI_STATS_KEYS.forEach(k => {
                const inp = document.getElementById('sinergi-inp-' + k);
                if (inp) inp.value = window.formatSinergiInt(stats[k]);
            });
            window.renderSinergiCustomFieldsEditor(customRows);
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        };
        window.closeSinergiEditModal = () => {
            const modal = document.getElementById('sinergi-edit-modal');
            if (!modal) return;
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        };
        window.saveSinergiStatsFromModal = () => {
            const stats = { ...window.SINERGI_STATS_DEFAULTS };
            window.SINERGI_STATS_KEYS.forEach(k => {
                const inp = document.getElementById('sinergi-inp-' + k);
                if (inp) stats[k] = window.parseSinergiInput(inp.value);
            });
            const custom_facility_rows = window.collectSinergiCustomRowsFromEditor();
            const payload = { ...stats, custom_facility_rows };
            localStorage.setItem(window.SINERGI_STATS_STORAGE_KEY, JSON.stringify(payload));
            window.applySinergiStatsToDOM();
            window.closeSinergiEditModal();
        };

        // --- DRAGGABLE DASHBOARD LOGIC (7 BOXES) ---
        window.applyDashboardLayout = () => {
            const grid = document.getElementById('dashboard-grid');
            if (!grid) return;
            const boxes = Array.from(grid.children);
            boxes.forEach((box, index) => {
                box.classList.remove('lg:col-span-3', 'lg:col-span-2', 'lg:col-span-4', 'lg:col-span-6', 'lg:col-span-8');
                
                // Format based on Position (Index)
                if (index === 0) {
                    // First slot is ALWAYS Wide
                    box.classList.add('lg:col-span-6');
                } else if (index === 1) {
                    // Second slot is ALWAYS for Strategis (Pinned)
                    box.classList.add('lg:col-span-2');
                } else {
                    // All other slots (2-6) are half width
                    box.classList.add('lg:col-span-4');
                }
            });
            try { if (window.initDashboardChart) window.initDashboardChart(); } catch(e){}
        };

        window.saveDashboardOrder = () => {
            const grid = document.getElementById('dashboard-grid');
            if (!grid) return;
            const order = Array.from(grid.children).map(box => box.getAttribute('data-id'));
            localStorage.setItem('dashboard_order_v7', JSON.stringify(order));
        };

        window.loadDashboardOrder = () => {
            const grid = document.getElementById('dashboard-grid');
            const saved = localStorage.getItem('dashboard_order_v7');
            if (!grid) return;
            
            const fixedBox = grid.querySelector('.js-fixed');
            if (!saved) {
                if (fixedBox && grid.children[1] !== fixedBox) grid.insertBefore(fixedBox, grid.children[1]);
                window.applyDashboardLayout();
                return;
            }

            try {
                let order = JSON.parse(saved);
                const boxes = Array.from(grid.children);
                // Ensure Strategis is at index 1 (Position 2)
                order = order.filter(id => id !== 'box-strategis');
                order.splice(1, 0, 'box-strategis');

                order.forEach(id => {
                    const box = boxes.find(b => b.getAttribute('data-id') === id);
                    if (box) grid.appendChild(box);
                });
                window.applyDashboardLayout();
            } catch(e) { console.error("Load Order Failed:", e); }
        };

        window.initDraggableDashboard = () => {
            const grid = document.getElementById('dashboard-grid');
            if (!grid) return;
            window.loadDashboardOrder();
            if (currentRole !== 'admin') return;

            if (window.dashboardSortable) window.dashboardSortable.destroy();
            window.dashboardSortable = new Sortable(grid, {
                animation: 250,
                ghostClass: 'dragging',
                filter: '.js-fixed',
                preventOnFilter: true,
                draggable: '.js-draggable',
                onEnd: () => {
                    // Force the fixed box back to Pos 2 (index 1) if it was pushed
                    const fixedBox = grid.querySelector('.js-fixed');
                    const children = Array.from(grid.children);
                    const idx = children.indexOf(fixedBox);
                    if (idx !== 1) {
                        grid.insertBefore(fixedBox, grid.children[idx < 1 ? 2 : 1]);
                    }
                    window.applyDashboardLayout();
                    window.saveDashboardOrder();
                    setTimeout(() => { if (window.initDashboardChart) window.initDashboardChart(); }, 150);
                }
            });
        };
        
        document.addEventListener('DOMContentLoaded', () => {
            try { window.applySinergiStatsToDOM(); } catch (e) { console.error('[Sinergi stats]', e); }
            const sinergiBox = document.querySelector('[data-id="box-sinergi"]');
            if (sinergiBox) {
                sinergiBox.addEventListener('dblclick', (e) => {
                    if (currentRole !== 'admin') return;
                    e.preventDefault();
                    e.stopPropagation();
                    window.openSinergiEditModal();
                });
            }
            setTimeout(() => { if (currentRole === 'admin') window.initDraggableDashboard(); }, 1200);
        });
