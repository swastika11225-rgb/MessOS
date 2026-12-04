// Main application logic: rendering, interactions, attendance, billing and feedback.
import { STORAGE_KEY, MEAL_RATES, MEAL_TIMINGS, MEAL_START_HOURS, CUTOFF_HOURS } from './config.js';
import { defaultState, buildUpcomingAttendanceDates } from './data/defaultState.js';

let countdownInterval = null;
    let state = loadState();
    let currentSelectedRating = 4;
    let currentSelectedTag = 'Taste & Spice';

    function loadState() {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          return JSON.parse(saved);
        }
      } catch (err) {
        console.error('Failed to load saved state:', err);
      }
      return JSON.parse(JSON.stringify(defaultState));
    }

    function saveState() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (err) {
        console.error('Failed to save state:', err);
      }
    }

    function resetDemoData() {
      state = JSON.parse(JSON.stringify(defaultState));
      state.attendance = buildUpcomingAttendanceDates();
      saveState();
      renderAll();
      showToast('Demo data restored to default values.', 'info');
    }

    // =========================================================================
    // 12-HOUR CUTOFF TIMER HELPERS
    // =========================================================================
    function getNextOccurrenceForDay(dayName, mealKey) {
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const targetDayIdx = dayNames.indexOf(dayName);
      const now = new Date();
      const { hour, minute } = MEAL_START_HOURS[mealKey];

      // Check if dayName matches one of the upcoming attendance rows first
      const matchedRow = state.attendance.find(r => r.day === dayName);
      if (matchedRow && matchedRow.isoDate) {
        const [y, m, d] = matchedRow.isoDate.split('-').map(Number);
        return new Date(y, m - 1, d, hour, minute, 0);
      }

      const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0);
      let diffDays = (targetDayIdx - now.getDay() + 7) % 7;
      if (diffDays === 0 && candidate <= now) {
        diffDays = 7;
      }
      candidate.setDate(candidate.getDate() + diffDays);
      return candidate;
    }

    function getMealCutoffInfo(mealDateObj) {
      const now = new Date();
      const cutoffTime = new Date(mealDateObj.getTime() - CUTOFF_HOURS * 60 * 60 * 1000);
      const msRemaining = cutoffTime.getTime() - now.getTime();
      const mealStarted = now.getTime() >= mealDateObj.getTime();

      if (mealStarted) {
        return { locked: true, label: 'Meal Served / Closed', urgent: false };
      }
      if (msRemaining <= 0) {
        return { locked: true, label: 'Locked (<12h to meal)', urgent: true };
      }

      const totalSeconds = Math.floor(msRemaining / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;

      const timeStr = days > 0
        ? `${days}d ${hours}h ${String(minutes).padStart(2, '0')}m`
        : `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;

      return {
        locked: false,
        label: `${timeStr} left to edit`,
        urgent: days === 0 && hours < 3
      };
    }

    function startLiveCutoffTimers() {
      if (countdownInterval) clearInterval(countdownInterval);
      countdownInterval = setInterval(() => {
        document.querySelectorAll('[data-cutoff-target]').forEach(el => {
          const ts = Number(el.getAttribute('data-cutoff-target'));
          if (!ts) return;
          const info = getMealCutoffInfo(new Date(ts));
          el.textContent = info.label;
        });
      }, 1000);
    }

    // Toast notification helper (replaces alert)
    function showToast(message, type = 'success') {
      const container = document.getElementById('toast-container');
      const toast = document.createElement('div');
      const bgClass = type === 'success'
        ? 'bg-slate-900 text-white border-brand-500'
        : 'bg-slate-800 text-white border-amber-400';

      toast.className = `pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border-l-4 shadow-lg text-xs sm:text-sm font-medium transition-all transform translate-y-2 opacity-0 ${bgClass}`;
      toast.innerHTML = `
        <i data-lucide="${type === 'success' ? 'check-circle-2' : 'info'}" class="w-4 h-4 shrink-0 ${type === 'success' ? 'text-brand-400' : 'text-amber-400'}"></i>
        <span>${message}</span>
      `;
      container.appendChild(toast);
      lucide.createIcons();

      requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
      });

      setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => toast.remove(), 250);
      }, 3000);
    }

    // =========================================================================
    // ROLE, DIETARY PREFERENCE & TAB SWITCHING
    // =========================================================================
    function setDietaryPreference(pref) {
      state.dietaryPref = pref;
      // Also update unlocked upcoming meals with Non-Veg options to match user's new default choice
      state.attendance.forEach(row => {
        if (!row.mealChoices) row.mealChoices = {};
        ['breakfast', 'lunch', 'snacks', 'dinner'].forEach(mealKey => {
          const meal = state.menu[row.day]?.[mealKey];
          const hasNonVeg = meal && (meal.type === 'both' || meal.type === 'non-veg') && meal.nonVegItems;
          const [y, m, d] = row.isoDate.split('-').map(Number);
          const { hour, minute } = MEAL_START_HOURS[mealKey];
          const cutoff = getMealCutoffInfo(new Date(y, m - 1, d, hour, minute, 0));
          if (hasNonVeg && !cutoff.locked) {
            row.mealChoices[mealKey] = pref;
          }
        });
      });
      saveState();
      renderDietaryUI();
      renderMenu();
      renderAttendance();
      renderDashboardKPIs();
      showToast(
        pref === 'veg'
          ? 'Default diet set to Pure Veg across upcoming meals.'
          : 'Default diet set to Non-Veg across upcoming meals.',
        'success'
      );
    }

    function selectMealDishChoice(dayName, mealKey, choice) {
      const mealDate = getNextOccurrenceForDay(dayName, mealKey);
      const cutoff = getMealCutoffInfo(mealDate);
      if (cutoff.locked) {
        showToast('Selection locked! Changes must be made at least 12 hours before the meal.', 'info');
        return;
      }

      // Sync with attendance row if this day is in the upcoming schedule
      const row = state.attendance.find(r => r.day === dayName);
      if (row) {
        if (!row.mealChoices) row.mealChoices = {};
        row.mealChoices[mealKey] = choice;
        row[mealKey] = true; // Ensure student is opted in when actively picking a dish
      } else {
        state.dietaryPref = choice;
      }

      saveState();
      renderMenu();
      renderAttendance();
      renderDashboardKPIs();
      if (state.role === 'admin') renderAdminHeadcount();
      showToast(`Selected ${choice === 'non-veg' ? 'Non-Veg Special' : 'Veg Option'} for ${dayName} ${mealKey}!`);
    }

    function getStudentChoiceForMeal(dayName, mealKey) {
      const row = state.attendance.find(r => r.day === dayName);
      if (row && row.mealChoices && row.mealChoices[mealKey]) {
        return row.mealChoices[mealKey];
      }
      return state.dietaryPref;
    }

    function setMenuFilter(filter) {
      state.menuFilter = filter;
      saveState();
      renderMenu();
    }

    function renderDietaryUI() {
      const vegBtn = document.getElementById('diet-veg-btn');
      const nonVegBtn = document.getElementById('diet-nonveg-btn');
      const attBadge = document.getElementById('attendance-diet-badge');

      if (state.dietaryPref === 'veg') {
        vegBtn.className = 'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all bg-white text-emerald-700 shadow-xs';
        nonVegBtn.className = 'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all text-slate-600 hover:text-slate-900';
        if (attBadge) {
          attBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white text-emerald-800 text-xs font-bold';
          attBadge.innerHTML = `<span class="w-2.5 h-2.5 rounded-xs border border-emerald-600 flex items-center justify-center"><span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span></span> Pure Veg`;
        }
      } else {
        nonVegBtn.className = 'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all bg-white text-rose-700 shadow-xs';
        vegBtn.className = 'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all text-slate-600 hover:text-slate-900';
        if (attBadge) {
          attBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white text-rose-800 text-xs font-bold';
          attBadge.innerHTML = `<span class="w-2.5 h-2.5 rounded-xs border border-rose-600 flex items-center justify-center"><span class="w-1.5 h-1.5 rounded-full bg-rose-600"></span></span> Non-Veg`;
        }
      }
    }

    function switchRole(role) {
      state.role = role;
      saveState();
      renderRoleUI();
      renderDashboardKPIs();
      showToast(`Switched to ${role === 'student' ? 'Student Portal' : 'Mess Manager Admin Portal'}`, 'info');
    }

    function renderRoleUI() {
      const studentBtn = document.getElementById('role-student-btn');
      const adminBtn = document.getElementById('role-admin-btn');
      const dietSwitcher = document.getElementById('student-diet-switcher');
      const subtitle = document.getElementById('header-subtitle');
      const adminEditMenuBtn = document.getElementById('admin-edit-menu-btn');
      const studentAttView = document.getElementById('student-attendance-view');
      const adminAttView = document.getElementById('admin-attendance-view');
      const tabLabelAtt = document.getElementById('tab-label-attendance');

      if (state.role === 'student') {
        studentBtn.className = 'flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all bg-white text-brand-700 shadow-xs';
        adminBtn.className = 'flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all text-slate-600 hover:text-slate-900';
        dietSwitcher.classList.remove('hidden');
        dietSwitcher.classList.add('inline-flex');
        subtitle.textContent = `Student Portal • Aarav Sharma (${state.dietaryPref === 'veg' ? 'Pure Veg' : 'Non-Veg'})`;
        adminEditMenuBtn.classList.add('hidden');
        adminEditMenuBtn.classList.remove('inline-flex');
        studentAttView.classList.remove('hidden');
        adminAttView.classList.add('hidden');
        tabLabelAtt.textContent = 'Meal Opt-Out & Attendance';
      } else {
        adminBtn.className = 'flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all bg-white text-brand-700 shadow-xs';
        studentBtn.className = 'flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all text-slate-600 hover:text-slate-900';
        dietSwitcher.classList.add('hidden');
        dietSwitcher.classList.remove('inline-flex');
        subtitle.textContent = 'Mess Manager Portal • Chef R. K. Tiwari (Kitchen Admin)';
        adminEditMenuBtn.classList.remove('hidden');
        adminEditMenuBtn.classList.add('inline-flex');
        studentAttView.classList.add('hidden');
        adminAttView.classList.remove('hidden');
        tabLabelAtt.textContent = 'Kitchen Headcount & Prep';
        renderAdminHeadcount();
      }
      renderDietaryUI();
    }

    function switchTab(tabName) {
      state.activeTab = tabName;
      saveState();

      const tabs = ['menu', 'attendance', 'billing', 'feedback'];
      tabs.forEach(t => {
        const panel = document.getElementById(`tab-panel-${t}`);
        const btn = document.getElementById(`tab-btn-${t}`);
        if (t === tabName) {
          panel.classList.remove('hidden');
          btn.className = 'tab-btn flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-semibold border-b-2 border-brand-600 text-brand-700 bg-white whitespace-nowrap transition';
        } else {
          panel.classList.add('hidden');
          btn.className = 'tab-btn flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-semibold border-b-2 border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/60 whitespace-nowrap transition';
        }
      });
    }

    // =========================================================================
    // TAB 1: WEEKLY MESS MENU RENDERING & ADMIN EDITING (VEG & NON-VEG)
    // =========================================================================
    function renderDietBadge(type) {
      if (type === 'veg') {
        return `
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span class="w-2.5 h-2.5 rounded-xs border border-emerald-600 flex items-center justify-center"><span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span></span>
            Pure Veg
          </span>`;
      }
      if (type === 'non-veg') {
        return `
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <span class="w-2.5 h-2.5 rounded-xs border border-rose-600 flex items-center justify-center"><span class="w-1.5 h-1.5 rounded-full bg-rose-600"></span></span>
            Non-Veg
          </span>`;
      }
      return `
        <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <span class="w-2.5 h-2.5 rounded-xs border border-emerald-600 flex items-center justify-center"><span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span></span>
          <span class="w-2.5 h-2.5 rounded-xs border border-rose-600 flex items-center justify-center"><span class="w-1.5 h-1.5 rounded-full bg-rose-600"></span></span>
          Veg + Non-Veg
        </span>`;
    }

    function renderMenu() {
      const days = Object.keys(state.menu);
      const dayContainer = document.getElementById('day-selector-pills');
      dayContainer.innerHTML = days.map(day => {
        const isActive = day === state.selectedDay;
        const hasNonVeg = Object.values(state.menu[day]).some(m => m.type === 'both' || m.type === 'non-veg');
        return `
          <button onclick="selectMenuDay('${day}')"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
              isActive
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
            }">
            <span>${day}</span>
            ${hasNonVeg ? `<span class="w-2 h-2 rounded-full bg-rose-500" title="Non-Veg Special Available"></span>` : ''}
          </button>
        `;
      }).join('');

      // Update filter button styles
      document.querySelectorAll('.menu-filter-btn').forEach(btn => {
        const filterVal = btn.getAttribute('data-filter');
        if (filterVal === state.menuFilter) {
          btn.className = 'menu-filter-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-900 shadow-xs transition';
        } else {
          btn.className = 'menu-filter-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
        }
      });

      const dayData = state.menu[state.selectedDay];
      const mealConfigs = [
        { key: 'breakfast', title: 'Breakfast', icon: 'coffee', accent: 'amber' },
        { key: 'lunch', title: 'Lunch', icon: 'sun', accent: 'emerald' },
        { key: 'snacks', title: 'Evening Snacks', icon: 'cookie', accent: 'orange' },
        { key: 'dinner', title: 'Dinner', icon: 'moon', accent: 'indigo' }
      ];

      const filteredMeals = mealConfigs.filter(m => {
        const meal = dayData[m.key];
        if (state.menuFilter === 'non-veg') {
          return meal.type === 'both' || meal.type === 'non-veg';
        }
        return true;
      });

      const grid = document.getElementById('menu-cards-grid');
      if (filteredMeals.length === 0) {
        grid.innerHTML = `
          <div class="col-span-full bg-white rounded-2xl p-8 border border-slate-200/80 text-center space-y-2">
            <p class="font-display font-bold text-slate-800">No Non-Veg Specials on ${state.selectedDay}</p>
            <p class="text-xs text-slate-500">All meals on ${state.selectedDay} are Pure Vegetarian. Switch filter to "All Meals" or check Tuesday, Wednesday, Friday, or Sunday.</p>
          </div>
        `;
        return;
      }

      grid.innerHTML = filteredMeals.map(m => {
        const meal = dayData[m.key];
        const hasNonVegOption = Boolean(meal.nonVegItems && meal.nonVegItems.trim() !== '');
        const chosenOption = getStudentChoiceForMeal(state.selectedDay, m.key);
        const isNonVegSelected = chosenOption === 'non-veg';
        const showOnlyVeg = state.menuFilter === 'veg';

        const mealDate = getNextOccurrenceForDay(state.selectedDay, m.key);
        const cutoff = getMealCutoffInfo(mealDate);

        let dishesHtml = '';
        if (showOnlyVeg || !hasNonVegOption) {
          dishesHtml = `
            <div class="p-3 rounded-xl bg-emerald-50/60 border border-emerald-100">
              <div class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-1">
                <span class="w-2.5 h-2.5 rounded-xs border border-emerald-600 flex items-center justify-center"><span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span></span>
                Standard Veg Menu
              </div>
              <p class="text-sm text-slate-700 leading-relaxed">${meal.vegItems}</p>
            </div>
          `;
        } else {
          dishesHtml = `
            <div class="space-y-2.5">
              <div onclick="selectMealDishChoice('${state.selectedDay}', '${m.key}', 'veg')" role="button" tabindex="0"
                class="p-2.5 rounded-xl cursor-pointer transition-all ${!isNonVegSelected ? 'bg-emerald-50/90 border-2 border-emerald-500 shadow-xs' : 'bg-slate-50 border border-slate-200/80 hover:border-emerald-300'}">
                <div class="flex items-center justify-between mb-1">
                  <span class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    <span class="w-2.5 h-2.5 rounded-xs border border-emerald-600 flex items-center justify-center"><span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span></span>
                    Veg Option
                  </span>
                  ${!isNonVegSelected
                    ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white flex items-center gap-1">Selected ✓</span>'
                    : '<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">Click to Select</span>'}
                </div>
                <p class="text-xs sm:text-sm text-slate-700 leading-relaxed">${meal.vegItems}</p>
              </div>

              <div onclick="selectMealDishChoice('${state.selectedDay}', '${m.key}', 'non-veg')" role="button" tabindex="0"
                class="p-2.5 rounded-xl cursor-pointer transition-all ${isNonVegSelected ? 'bg-rose-50/90 border-2 border-rose-500 shadow-xs' : 'bg-rose-50/30 border border-rose-100 hover:border-rose-300'}">
                <div class="flex items-center justify-between mb-1">
                  <span class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700">
                    <span class="w-2.5 h-2.5 rounded-xs border border-rose-600 flex items-center justify-center"><span class="w-1.5 h-1.5 rounded-full bg-rose-600"></span></span>
                    Non-Veg Option
                  </span>
                  ${isNonVegSelected
                    ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white flex items-center gap-1">Selected ✓</span>'
                    : '<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-rose-200 text-rose-700">Click to Select</span>'}
                </div>
                <p class="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed">${meal.nonVegItems}</p>
              </div>
            </div>
          `;
        }

        return `
          <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition flex flex-col justify-between space-y-4">
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <span class="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-${m.accent}-600 bg-${m.accent}-50 px-2.5 py-1 rounded-lg">
                  <i data-lucide="${m.icon}" class="w-3.5 h-3.5"></i> ${m.title}
                </span>
                ${renderDietBadge(showOnlyVeg ? 'veg' : meal.type)}
              </div>

              <div>
                <p class="text-xs text-slate-400 font-medium flex items-center gap-1 mb-2.5">
                  <i data-lucide="clock" class="w-3 h-3"></i> ${MEAL_TIMINGS[m.key]}
                </p>
                ${dishesHtml}
              </div>
            </div>

            <div class="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span class="flex items-center gap-1 font-medium ${cutoff.locked ? 'text-rose-600' : cutoff.urgent ? 'text-amberwarm-600' : 'text-slate-500'}">
                <i data-lucide="${cutoff.locked ? 'lock' : 'timer'}" class="w-3.5 h-3.5"></i>
                <span data-cutoff-target="${mealDate.getTime()}">${cutoff.label}</span>
              </span>
              <span class="font-semibold text-slate-700">Rebate: ₹${MEAL_RATES[m.key]}</span>
            </div>
          </div>
        `;
      }).join('');

      lucide.createIcons();
    }

    function selectMenuDay(day) {
      state.selectedDay = day;
      saveState();
      renderMenu();
    }

    function openEditMenuModal() {
      const dayData = state.menu[state.selectedDay];
      document.getElementById('modal-menu-title').textContent = `Edit ${state.selectedDay} Menu`;

      ['breakfast', 'lunch', 'snacks', 'dinner'].forEach(mealKey => {
        document.getElementById(`edit-${mealKey}-type`).value = dayData[mealKey].type || 'veg';
        document.getElementById(`edit-${mealKey}-veg`).value = dayData[mealKey].vegItems || '';
        document.getElementById(`edit-${mealKey}-nonveg`).value = dayData[mealKey].nonVegItems || '';
      });

      const modal = document.getElementById('edit-menu-modal');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function closeEditMenuModal() {
      const modal = document.getElementById('edit-menu-modal');
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    function saveEditedMenu(e) {
      e.preventDefault();
      const dayData = state.menu[state.selectedDay];

      ['breakfast', 'lunch', 'snacks', 'dinner'].forEach(mealKey => {
        const vegText = document.getElementById(`edit-${mealKey}-veg`).value.trim();
        const nonVegText = document.getElementById(`edit-${mealKey}-nonveg`).value.trim();
        let selectedType = document.getElementById(`edit-${mealKey}-type`).value;

        if (nonVegText && selectedType === 'veg') {
          selectedType = 'both';
        } else if (!nonVegText) {
          selectedType = 'veg';
        }

        dayData[mealKey].vegItems = vegText;
        dayData[mealKey].nonVegItems = nonVegText;
        dayData[mealKey].type = selectedType;
      });

      saveState();
      renderMenu();
      renderAdminHeadcount();
      closeEditMenuModal();
      showToast(`${state.selectedDay}'s Veg & Non-Veg menu updated for all students!`);
    }

    // =========================================================================
    // TAB 2: ATTENDANCE OPT-OUT & ADMIN HEADCOUNT
    // =========================================================================
    function renderAttendance() {
      const tbody = document.getElementById('student-attendance-tbody');
      const meals = ['breakfast', 'lunch', 'snacks', 'dinner'];

      tbody.innerHTML = state.attendance.map((row, idx) => {
        const activeCount = meals.filter(m => row[m]).length;
        const dayRebate = meals.reduce((sum, m) => sum + (row[m] ? 0 : MEAL_RATES[m]), 0);
        const [y, mo, d] = row.isoDate.split('-').map(Number);

        const togglesHtml = meals.map(m => {
          const checked = row[m];
          const { hour, minute } = MEAL_START_HOURS[m];
          const mealDate = new Date(y, mo - 1, d, hour, minute, 0);
          const cutoff = getMealCutoffInfo(mealDate);

          const menuEntry = state.menu[row.day]?.[m];
          const hasNonVeg = menuEntry && (menuEntry.type === 'both' || menuEntry.type === 'non-veg') && menuEntry.nonVegItems;
          const currentChoice = (row.mealChoices && row.mealChoices[m]) || state.dietaryPref;

          const dietSelectorHtml = checked && hasNonVeg ? `
            <div class="mt-1.5 inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
              <button type="button" ${cutoff.locked ? 'disabled' : ''} onclick="toggleAttendanceDietChoice(${idx}, '${m}', 'veg')"
                class="px-1.5 py-0.5 rounded-md text-[10px] font-bold transition ${currentChoice === 'veg' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900'} ${cutoff.locked ? 'opacity-60 cursor-not-allowed' : ''}">
                Veg
              </button>
              <button type="button" ${cutoff.locked ? 'disabled' : ''} onclick="toggleAttendanceDietChoice(${idx}, '${m}', 'non-veg')"
                class="px-1.5 py-0.5 rounded-md text-[10px] font-bold transition ${currentChoice === 'non-veg' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:text-slate-900'} ${cutoff.locked ? 'opacity-60 cursor-not-allowed' : ''}">
                Non-Veg
              </button>
            </div>
          ` : '';

          return `
            <td class="py-3.5 px-4 text-center align-top">
              <button type="button" ${cutoff.locked ? 'disabled' : ''} onclick="toggleMealAttendance(${idx}, '${m}')" aria-label="Toggle ${m} for ${row.date}"
                class="relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${checked ? 'bg-brand-600' : 'bg-slate-200'} ${cutoff.locked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}">
                <span class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${checked ? 'translate-x-5' : 'translate-x-0'}"></span>
              </button>
              <div class="text-[11px] font-medium mt-1 ${checked ? 'text-brand-700' : 'text-slate-400'}">
                ${checked ? 'Eating' : 'Skipped'}
              </div>
              ${dietSelectorHtml}
              <div class="text-[10px] mt-1 font-medium ${cutoff.locked ? 'text-rose-500' : 'text-slate-400'}" data-cutoff-target="${mealDate.getTime()}">
                ${cutoff.label}
              </div>
            </td>
          `;
        }).join('');

        return `
          <tr class="hover:bg-slate-50/70 transition">
            <td class="py-3.5 px-5 align-top">
              <p class="font-semibold text-slate-900">${row.date}</p>
              <p class="text-xs text-slate-400">${row.day}</p>
            </td>
            ${togglesHtml}
            <td class="py-3.5 px-5 text-right align-top">
              <span class="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold ${
                dayRebate > 0 ? 'bg-amberwarm-50 text-amberwarm-600' : 'bg-brand-50 text-brand-700'
              }">
                ${dayRebate > 0 ? `Saved ₹${dayRebate}` : `${activeCount}/4 Active`}
              </span>
            </td>
          </tr>
        `;
      }).join('');

      document.getElementById('attendance-total-rebate').textContent = `₹${calculateRebateTotal()}`;

      // Populate Admin prep date dropdown
      const adminSelect = document.getElementById('admin-prep-date');
      const currentVal = adminSelect.value || '0';
      adminSelect.innerHTML = state.attendance.map((row, idx) =>
        `<option value="${idx}" ${String(idx) === currentVal ? 'selected' : ''}>${row.date} (${row.day})</option>`
      ).join('');
    }

    function toggleAttendanceDietChoice(dayIdx, mealKey, choice) {
      const row = state.attendance[dayIdx];
      const [y, mo, d] = row.isoDate.split('-').map(Number);
      const { hour, minute } = MEAL_START_HOURS[mealKey];
      const cutoff = getMealCutoffInfo(new Date(y, mo - 1, d, hour, minute, 0));
      if (cutoff.locked) {
        showToast('12-hour cutoff passed! Meal preference is locked for kitchen prep.', 'info');
        return;
      }

      if (!row.mealChoices) row.mealChoices = {};
      row.mealChoices[mealKey] = choice;
      saveState();
      renderAttendance();
      renderMenu();
      renderDashboardKPIs();
      if (state.role === 'admin') renderAdminHeadcount();
      showToast(`${row.date} ${mealKey} set to ${choice === 'non-veg' ? 'Non-Veg' : 'Veg'}.`);
    }

    function toggleMealAttendance(dayIdx, mealKey) {
      const row = state.attendance[dayIdx];
      const [y, mo, d] = row.isoDate.split('-').map(Number);
      const { hour, minute } = MEAL_START_HOURS[mealKey];
      const cutoff = getMealCutoffInfo(new Date(y, mo - 1, d, hour, minute, 0));
      if (cutoff.locked) {
        showToast('12-hour cutoff passed! You can no longer opt-out or modify this meal.', 'info');
        return;
      }

      state.attendance[dayIdx][mealKey] = !state.attendance[dayIdx][mealKey];
      saveState();
      renderAttendance();
      renderBilling();
      renderDashboardKPIs();
      if (state.role === 'admin') renderAdminHeadcount();

      const statusText = state.attendance[dayIdx][mealKey] ? 'Opted IN for' : `Opted OUT of (₹${MEAL_RATES[mealKey]} rebate added)`;
      showToast(`${state.attendance[dayIdx].date} ${mealKey}: ${statusText}`);
    }

    function getMealVegNonVegSplit(dayRow, mealKey, offset) {
      const studentDelta = dayRow[mealKey] ? 0 : 1;
      const optOuts = dayRow.baseOptOuts + offset + studentDelta;
      const totalEating = Math.max(0, state.totalStudents - optOuts);

      const menuEntry = state.menu[dayRow.day] ? state.menu[dayRow.day][mealKey] : null;
      const hasNonVegMenu = menuEntry && (menuEntry.type === 'both' || menuEntry.type === 'non-veg') && menuEntry.nonVegItems;

      if (!hasNonVegMenu) {
        return { totalEating, optOuts, vegPlates: totalEating, nonVegPlates: 0, hasNonVegMenu: false };
      }

      // Proportional split based on hostel boarder preferences + active user's specific meal choice
      const vegRatio = state.baseVegBoarders / state.totalStudents;
      let vegPlates = Math.round(totalEating * vegRatio);
      const userChoice = (dayRow.mealChoices && dayRow.mealChoices[mealKey]) || state.dietaryPref;
      if (dayRow[mealKey]) {
        vegPlates = userChoice === 'veg' ? Math.min(totalEating, vegPlates + 1) : Math.max(0, vegPlates - 1);
      }
      const nonVegPlates = Math.max(0, totalEating - vegPlates);
      return { totalEating, optOuts, vegPlates, nonVegPlates, hasNonVegMenu: true };
    }

    function renderAdminHeadcount() {
      const selectEl = document.getElementById('admin-prep-date');
      const dayIdx = parseInt(selectEl.value || '0', 10);
      const dayRow = state.attendance[dayIdx] || state.attendance[0];

      const meals = [
        { key: 'breakfast', title: 'Breakfast Prep', offset: 4 },
        { key: 'lunch', title: 'Lunch Prep', offset: 0 },
        { key: 'snacks', title: 'Snacks Prep', offset: 8 },
        { key: 'dinner', title: 'Dinner Prep', offset: 2 }
      ];

      const container = document.getElementById('admin-headcount-cards');
      container.innerHTML = meals.map(m => {
        const split = getMealVegNonVegSplit(dayRow, m.key, m.offset);
        const pct = Math.round((split.totalEating / state.totalStudents) * 100);

        return `
          <div class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wider text-slate-500">${m.title}</span>
              <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-brand-100 text-brand-800">${pct}% Turnout</span>
            </div>
            <div>
              <p class="text-2xl font-display font-extrabold text-slate-900">${split.totalEating} <span class="text-xs font-normal text-slate-500">plates total</span></p>
              <p class="text-xs text-slate-500 mt-0.5">${split.optOuts} students opted out</p>
            </div>

            <!-- Veg vs Non-Veg Plate Split Breakdown -->
            <div class="grid grid-cols-2 gap-2 pt-1">
              <div class="bg-white rounded-xl p-2 border border-emerald-100">
                <div class="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <span class="w-2 h-2 rounded-xs border border-emerald-600 flex items-center justify-center"><span class="w-1 h-1 rounded-full bg-emerald-600"></span></span>
                  Veg Plates
                </div>
                <p class="text-sm font-bold text-slate-900 mt-0.5">${split.vegPlates}</p>
              </div>
              <div class="bg-white rounded-xl p-2 border ${split.hasNonVegMenu ? 'border-rose-100' : 'border-slate-100 opacity-60'}">
                <div class="flex items-center gap-1 text-[11px] font-semibold ${split.hasNonVegMenu ? 'text-rose-700' : 'text-slate-400'}">
                  <span class="w-2 h-2 rounded-xs border ${split.hasNonVegMenu ? 'border-rose-600' : 'border-slate-400'} flex items-center justify-center"><span class="w-1 h-1 rounded-full ${split.hasNonVegMenu ? 'bg-rose-600' : 'bg-slate-400'}"></span></span>
                  Non-Veg
                </div>
                <p class="text-sm font-bold text-slate-900 mt-0.5">${split.hasNonVegMenu ? split.nonVegPlates : 'N/A'}</p>
              </div>
            </div>

            <div class="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
              <div class="bg-brand-600 h-2 rounded-full transition-all duration-300" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    // =========================================================================
    // TAB 3: BILLING & REBATE CALCULATOR
    // =========================================================================
    function calculateRebateTotal() {
      const meals = ['breakfast', 'lunch', 'snacks', 'dinner'];
      return state.attendance.reduce((total, row) => {
        return total + meals.reduce((sum, m) => sum + (row[m] ? 0 : MEAL_RATES[m]), 0);
      }, 0);
    }

    function calculateExtrasTotal() {
      return state.billing.extras.reduce((sum, item) => sum + item.price * item.qty, 0);
    }

    function renderBilling() {
      const rebate = calculateRebateTotal();
      const extras = calculateExtrasTotal();
      const netTotal = Math.max(0, state.billing.baseFee + state.billing.establishmentFee + extras - rebate);

      document.getElementById('bill-extras-amount').textContent = `+ ₹${extras.toFixed(2)}`;
      document.getElementById('bill-rebate-amount').textContent = `- ₹${rebate.toFixed(2)}`;
      document.getElementById('bill-net-total').textContent = `₹${netTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

      const badge = document.getElementById('bill-status-badge');
      const payBtn = document.getElementById('toggle-pay-btn');
      if (state.billing.isPaid) {
        badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-50 text-brand-700 border border-brand-200 self-start sm:self-auto';
        badge.innerHTML = `<i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i> Paid & Verified`;
        payBtn.className = 'px-5 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-semibold text-sm transition flex items-center justify-center gap-2';
        payBtn.innerHTML = `<i data-lucide="rotate-ccw" class="w-4 h-4"></i><span>Mark Unpaid</span>`;
      } else {
        badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amberwarm-50 text-amberwarm-600 border border-amberwarm-200 self-start sm:self-auto';
        badge.innerHTML = `<i data-lucide="clock" class="w-3.5 h-3.5"></i> Payment Pending`;
        payBtn.className = 'px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold text-sm shadow-md transition flex items-center justify-center gap-2';
        payBtn.innerHTML = `<i data-lucide="credit-card" class="w-4 h-4"></i><span>Mark as Paid</span>`;
      }

      const extrasContainer = document.getElementById('extra-items-list');
      extrasContainer.innerHTML = state.billing.extras.map((item, idx) => `
        <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
          <div>
            <p class="text-sm font-semibold text-slate-800">${item.name}</p>
            <p class="text-xs text-slate-500">₹${item.price} per coupon</p>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="updateExtraQty(${idx}, -1)" class="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 transition">-</button>
            <span class="w-6 text-center text-sm font-bold text-slate-900">${item.qty}</span>
            <button onclick="updateExtraQty(${idx}, 1)" class="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 transition">+</button>
          </div>
        </div>
      `).join('');

      lucide.createIcons();
    }

    function updateExtraQty(idx, delta) {
      state.billing.extras[idx].qty = Math.max(0, state.billing.extras[idx].qty + delta);
      saveState();
      renderBilling();
      renderDashboardKPIs();
    }

    function resetExtras() {
      state.billing.extras.forEach(item => (item.qty = 0));
      saveState();
      renderBilling();
      renderDashboardKPIs();
      showToast('Extra coupon items reset to 0.', 'info');
    }

    function toggleBillPayment() {
      state.billing.isPaid = !state.billing.isPaid;
      saveState();
      renderBilling();
      showToast(state.billing.isPaid ? 'Mess bill marked as Paid!' : 'Mess bill marked as Pending.');
    }

    // =========================================================================
    // TAB 4: STUDENT FEEDBACK & RATINGS
    // =========================================================================
    function setRating(val) {
      currentSelectedRating = val;
      document.querySelectorAll('.star-btn').forEach(btn => {
        const starVal = parseInt(btn.getAttribute('data-val'), 10);
        if (starVal <= val) {
          btn.classList.add('text-amber-400', 'border-amber-200', 'bg-amber-50/40');
          btn.classList.remove('text-slate-300');
          btn.innerHTML = `<i data-lucide="star" class="w-5 h-5 fill-amber-400"></i>`;
        } else {
          btn.classList.remove('text-amber-400', 'border-amber-200', 'bg-amber-50/40');
          btn.classList.add('text-slate-300');
          btn.innerHTML = `<i data-lucide="star" class="w-5 h-5"></i>`;
        }
      });
      lucide.createIcons();
    }

    function selectFbTag(btnEl, tag) {
      currentSelectedTag = tag;
      document.querySelectorAll('.fb-tag-btn').forEach(b => {
        b.className = 'fb-tag-btn px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition';
      });
      btnEl.className = 'fb-tag-btn px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-600 bg-brand-50 text-brand-700 transition';
    }

    function submitFeedback(e) {
      e.preventDefault();
      const meal = document.getElementById('fb-meal').value;
      const comment = document.getElementById('fb-comment').value.trim();
      if (!comment) return;

      const author = state.role === 'student'
        ? `Aarav Sharma (Room 204-B • ${state.dietaryPref === 'veg' ? 'Veg' : 'Non-Veg'})`
        : 'Mess Manager Note (Admin)';

      state.feedbacks.unshift({
        id: Date.now(),
        student: author,
        meal,
        rating: currentSelectedRating,
        tag: currentSelectedTag,
        comment,
        time: 'Just now'
      });

      document.getElementById('fb-comment').value = '';
      saveState();
      renderFeedback();
      renderDashboardKPIs();
      showToast('Thank you! Your meal feedback has been logged.');
    }

    function renderFeedback() {
      const list = document.getElementById('feedback-list');
      const total = state.feedbacks.length;
      const avg = total > 0
        ? (state.feedbacks.reduce((s, f) => s + f.rating, 0) / total).toFixed(1)
        : '5.0';

      document.getElementById('avg-rating-pill').textContent = `Avg: ${avg} / 5.0`;

      list.innerHTML = state.feedbacks.map(fb => {
        const stars = Array.from({ length: 5 }, (_, i) =>
          `<i data-lucide="star" class="w-3.5 h-3.5 ${i < fb.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-200'}"></i>`
        ).join('');

        return `
          <div class="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="font-semibold text-sm text-slate-900">${fb.student}</span>
                <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-600">${fb.meal}</span>
                <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-brand-50 text-brand-700">${fb.tag}</span>
              </div>
              <div class="flex items-center gap-1">${stars}</div>
            </div>
            <p class="text-sm text-slate-700 leading-relaxed">${fb.comment}</p>
            <p class="text-[11px] text-slate-400">${fb.time}</p>
          </div>
        `;
      }).join('');

      lucide.createIcons();
    }

    // =========================================================================
    // TOP KPI CARDS SYNCHRONIZATION
    // =========================================================================
    function renderDashboardKPIs() {
      const meals = ['breakfast', 'lunch', 'snacks', 'dinner'];
      const todayRow = state.attendance[0];
      const activeToday = meals.filter(m => todayRow[m]).length;

      const rebate = calculateRebateTotal();
      const extras = calculateExtrasTotal();
      const netBill = Math.max(0, state.billing.baseFee + state.billing.establishmentFee + extras - rebate);

      const dinnerSplit = getMealVegNonVegSplit(todayRow, 'dinner', 2);

      const totalFb = state.feedbacks.length;
      const avgRating = totalFb > 0
        ? (state.feedbacks.reduce((s, f) => s + f.rating, 0) / totalFb).toFixed(1)
        : '5.0';

      if (state.role === 'student') {
        document.getElementById('kpi-1-label').textContent = "Today's Meal Status";
        document.getElementById('kpi-1-value').textContent = `${activeToday} / 4 Active`;
        document.getElementById('kpi-1-sub').innerHTML = activeToday === 4
          ? `<i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i> All meals opted in (${state.dietaryPref === 'veg' ? 'Veg' : 'Non-Veg'})`
          : `<i data-lucide="info" class="w-3.5 h-3.5 text-amberwarm-600"></i> ${4 - activeToday} meal(s) skipped today`;

        document.getElementById('kpi-2-label').textContent = 'Estimated Monthly Bill';
        document.getElementById('kpi-2-value').textContent = `₹${netBill.toLocaleString('en-IN')}`;
        document.getElementById('kpi-2-sub').innerHTML = `<i data-lucide="sparkles" class="w-3.5 h-3.5"></i> ₹${rebate} rebate saved`;
      } else {
        document.getElementById('kpi-1-label').textContent = 'Active Boarders Today';
        document.getElementById('kpi-1-value').textContent = `${state.totalStudents} Students`;
        document.getElementById('kpi-1-sub').innerHTML = `<i data-lucide="utensils" class="w-3.5 h-3.5"></i> ${state.baseVegBoarders} Veg • ${state.totalStudents - state.baseVegBoarders} Non-Veg`;

        document.getElementById('kpi-2-label').textContent = 'Est. Monthly Collection';
        document.getElementById('kpi-2-value').textContent = '₹8.64 L';
        document.getElementById('kpi-2-sub').innerHTML = `<i data-lucide="trending-up" class="w-3.5 h-3.5"></i> 94% dues cleared`;
      }

      document.getElementById('kpi-3-label').textContent = 'Kitchen Headcount (Dinner)';
      document.getElementById('kpi-3-value').textContent = `${dinnerSplit.totalEating} / ${state.totalStudents}`;
      document.getElementById('kpi-3-sub').innerHTML = dinnerSplit.hasNonVegMenu
        ? `<i data-lucide="leaf" class="w-3.5 h-3.5 text-brand-600"></i> ${dinnerSplit.vegPlates} Veg • ${dinnerSplit.nonVegPlates} Non-Veg`
        : `<i data-lucide="leaf" class="w-3.5 h-3.5 text-brand-600"></i> ${dinnerSplit.optOuts} opt-outs (Pure Veg Night)`;

      document.getElementById('kpi-4-value').textContent = `${avgRating} ★`;
      document.getElementById('feedback-count-badge').textContent = totalFb;

      lucide.createIcons();
    }

    function renderAll() {
      renderRoleUI();
      switchTab(state.activeTab);
      renderMenu();
      renderAttendance();
      renderAdminHeadcount();
      renderBilling();
      renderFeedback();
      renderDashboardKPIs();
      setRating(currentSelectedRating);
      startLiveCutoffTimers();
      lucide.createIcons();
    }

    window.addEventListener('DOMContentLoaded', renderAll);
// Compatibility bridge: existing inline HTML handlers call these functions.
Object.assign(window, {
  closeEditMenuModal,
  openEditMenuModal,
  renderAdminHeadcount,
  resetDemoData,
  resetExtras,
  saveEditedMenu,
  selectFbTag,
  setDietaryPreference,
  setMenuFilter,
  setRating,
  submitFeedback,
  switchRole,
  switchTab,
  toggleBillPayment,
  selectMenuDay,
  selectMealDishChoice,
  toggleAttendanceDietChoice,
  toggleMealAttendance,
  updateExtraQty
});
