import {
  db,
  loadScript,
  showAlert,
  showConfirm,
  invalidatePlatesCache,
  calculate1RM,
  calculateVolume,
  getOrderedExercises,
  saveExercisesOrder,
} from "./utils.js";

let exerciseList;
let addNewExerciseForm;
let newExerciseNameInput;
let chartView;
let backToExercisesBtn;
let exercisesView;
let chartTitle;
let chart;
let resetZoomBtn;
let goalWeightInput;
let saveGoalBtn;
let currentChartExercise;
let plateList;
let addNewPlateForm;
let chartGoalToggle;
let chartGoalRow;
let rangeButtons;
let currentTimeRange = "ALL";
const expandedExerciseIds = new Set();

function getCategoryBadgeLabel(category, barWeight) {
  if (category === "barbell") {
    return `Barbell • ${barWeight ?? 20} kg`;
  }
  if (category === "auxiliary") {
    return "Auxiliary";
  }
  if (category === "bodyweight") {
    return "Bodyweight";
  }
  return category || "Barbell";
}

export function initExercises() {
  exerciseList = document.getElementById("exercise-list");
  addNewExerciseForm = document.getElementById("add-new-exercise-form");
  newExerciseNameInput = document.getElementById("new-exercise-name");
  chartView = document.getElementById("chart-view");
  backToExercisesBtn = document.getElementById("back-to-exercises-btn");
  exercisesView = document.getElementById("exercises");
  chartTitle = document.getElementById("chart-title");
  resetZoomBtn = document.getElementById("reset-zoom-btn");
  goalWeightInput = document.getElementById("goal-weight-input");
  saveGoalBtn = document.getElementById("save-goal-btn");
  plateList = document.getElementById("plate-list");
  addNewPlateForm = document.getElementById("add-new-plate-form");
  chartGoalToggle = document.getElementById("chart-goal-toggle");
  chartGoalRow = document.getElementById("chart-goal-row");
  rangeButtons = document.querySelectorAll(".range-btn");

  // Initialize event listeners only once
  if (!initExercises.initialized) {
    resetZoomBtn.addEventListener("click", () => {
      if (chart) chart.resetZoom();
    });

    chartGoalToggle.addEventListener("click", () => {
      chartGoalRow.classList.toggle("hidden");
    });

    rangeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        rangeButtons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        currentTimeRange = btn.dataset.range;
        if (currentChartExercise) renderChart(currentChartExercise);
      });
    });

    saveGoalBtn.addEventListener("click", async () => {
      if (!currentChartExercise) return;
      const goal = parseFloat(goalWeightInput.value);
      const exerciseData = await db.exercises.get({
        name: currentChartExercise,
      });
      if (exerciseData) {
        await db.exercises.update(exerciseData.id, {
          goalWeight: isNaN(goal) ? null : goal,
        });
        await renderChart(currentChartExercise);
        await showAlert("Goal saved!");
      }
    });

    const categorySelect = document.getElementById("new-exercise-category");
    const barWeightGroup = document.getElementById("new-exercise-bar-weight-group");
    const barWeightSelect = document.getElementById("new-exercise-bar-weight");
    if (categorySelect && barWeightGroup) {
      categorySelect.addEventListener("change", (e) => {
        if (e.target.value === "barbell") {
          barWeightGroup.style.display = "block";
          if (barWeightSelect.value === "0") barWeightSelect.value = "20";
        } else {
          barWeightGroup.style.display = "none";
          barWeightSelect.value = "0";
        }
      });
    }

    addNewExerciseForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newExerciseName = newExerciseNameInput.value.trim();
      const category = document.getElementById("new-exercise-category")?.value || "barbell";
      let barWeight = parseInt(
        document.getElementById("new-exercise-bar-weight").value,
      );
      if (isNaN(barWeight) || category !== "barbell") barWeight = 0;

      if (newExerciseName) {
        const allEx = await db.exercises.toArray();
        const maxOrder = allEx.reduce(
          (max, ex) =>
            Math.max(
              max,
              typeof ex.order === "number" ? ex.order : (ex.id || 0),
            ),
          -1,
        );
        await db.exercises.add({
          name: newExerciseName,
          barWeight: barWeight,
          category: category,
          order: maxOrder + 1,
        });
        await renderExerciseManagementList();
        newExerciseNameInput.value = "";
        await showAlert("Exercise added! Go to 'Log Workout' to see it in the list.");
      }
    });

    exerciseList.addEventListener("click", async (e) => {
      const viewBtn = e.target.closest(".view-history-btn");
      if (viewBtn) {
        const exerciseName = viewBtn.dataset.name;
        await renderChart(exerciseName);
        return;
      }
      const deleteBtn = e.target.closest(".delete-exercise-btn");
      if (deleteBtn) {
        const id = parseInt(deleteBtn.dataset.id);
        const confirmed = await showConfirm("Delete this exercise? This won't remove it from past workouts.");
        if (confirmed) {
          expandedExerciseIds.delete(id);
          await db.exercises.delete(id);
          await renderExerciseManagementList();
        }
        return;
      }

      // Handle expanding / collapsing accordion drawer
      const toggleBtn = e.target.closest(".toggle-details-btn");
      const titleGroup = e.target.closest(".exercise-manage-title-group");
      if (toggleBtn || titleGroup) {
        const item = (toggleBtn || titleGroup).closest(".exercise-manage-item");
        if (item) {
          const id = parseInt(item.dataset.id);
          const drawer = item.querySelector(".exercise-details-drawer");
          const btn = item.querySelector(".toggle-details-btn");
          const isExpanded = drawer?.classList.toggle("expanded");
          if (btn) {
            btn.setAttribute("aria-expanded", isExpanded ? "true" : "false");
            btn.setAttribute("aria-label", isExpanded ? "Collapse settings" : "Expand settings");
          }
          if (isExpanded) {
            expandedExerciseIds.add(id);
          } else {
            expandedExerciseIds.delete(id);
          }
        }
      }
    });

    exerciseList.addEventListener("change", async (e) => {
      if (e.target.classList.contains("bar-weight-select")) {
        const id = parseInt(e.target.dataset.id);
        const barWeight = parseInt(e.target.value);
        await db.exercises.update(id, { barWeight: barWeight });
        const item = e.target.closest(".exercise-manage-item");
        const badge = item?.querySelector(".exercise-badge");
        if (badge) {
          badge.textContent = `Barbell • ${barWeight} kg`;
        }
      }
      if (e.target.classList.contains("category-select")) {
        const id = parseInt(e.target.dataset.id);
        const category = e.target.value;
        const updates = { category: category };
        if (category !== "barbell") updates.barWeight = 0;
        await db.exercises.update(id, updates);
        await renderExerciseManagementList();
      }
    });

    backToExercisesBtn.addEventListener("click", () => {
      chartView.hidden = true;
      exercisesView.hidden = false;
    });

    addNewPlateForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const weight = parseFloat(
        document.getElementById("new-plate-weight").value,
      );
      const amount = parseInt(
        document.getElementById("new-plate-amount").value,
      );
      const color = document.getElementById("new-plate-color").value;
      if (weight > 0 && amount > 0) {
        const existingPlate = await db.plates.get({ weight: weight });
        if (existingPlate) {
          await db.plates.update(existingPlate.id, {
            amount: existingPlate.amount + amount,
            color: color,
          });
        } else {
          await db.plates.add({ weight: weight, amount: amount, color: color });
        }
        invalidatePlatesCache();
        await renderPlateList();
        addNewPlateForm.reset();
        document.getElementById("new-plate-color").value = "#cfcfcf";
      }
    });

    plateList.addEventListener("click", async (e) => {
      const deleteBtn = e.target.closest(".delete-plate-btn");
      if (deleteBtn) {
        const id = parseInt(deleteBtn.dataset.id);
        await db.plates.delete(id);
        invalidatePlatesCache();
        await renderPlateList();
      }
    });

    const setupDragAndDrop = () => {
      exerciseList.addEventListener("pointerdown", (e) => {
        const handle = e.target.closest(".drag-handle");
        if (!handle || e.button !== 0) return;
        const item = handle.closest(".exercise-manage-item");
        if (!item) return;

        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        const initialRect = item.getBoundingClientRect();
        const offsetY = startY - initialRect.top;
        let isDragging = false;
        let placeholder = null;

        const onPointerMove = (moveEvent) => {
          const deltaX = moveEvent.clientX - startX;
          const deltaY = moveEvent.clientY - startY;

          if (!isDragging) {
            if (Math.hypot(deltaX, deltaY) < 5) return;
            isDragging = true;
            if (navigator.vibrate) {
              try {
                navigator.vibrate(25);
              } catch (_) {}
            }

            placeholder = document.createElement("div");
            placeholder.className = "drag-placeholder";
            placeholder.style.height = `${initialRect.height}px`;
            item.parentNode.insertBefore(placeholder, item);

            item.classList.add("is-dragging");
            item.style.position = "fixed";
            item.style.left = `${initialRect.left}px`;
            item.style.width = `${initialRect.width}px`;
            item.style.top = `${moveEvent.clientY - offsetY}px`;
            item.style.zIndex = "1000";
          }

          item.style.top = `${moveEvent.clientY - offsetY}px`;

          // Edge autoscroll for long lists
          const viewportHeight = window.innerHeight;
          if (moveEvent.clientY < 70) {
            window.scrollBy({ top: -8, behavior: "auto" });
          } else if (moveEvent.clientY > viewportHeight - 80) {
            window.scrollBy({ top: 8, behavior: "auto" });
          }

          const siblings = Array.from(
            exerciseList.querySelectorAll(".exercise-manage-item:not(.is-dragging)"),
          );
          if (siblings.length > 0) {
            const firstRect = siblings[0].getBoundingClientRect();
            const lastRect = siblings[siblings.length - 1].getBoundingClientRect();
            if (moveEvent.clientY < firstRect.top) {
              if (placeholder.nextSibling !== siblings[0]) {
                exerciseList.insertBefore(placeholder, siblings[0]);
              }
            } else if (moveEvent.clientY > lastRect.bottom) {
              if (placeholder !== exerciseList.lastElementChild) {
                exerciseList.appendChild(placeholder);
              }
            } else {
              for (const sib of siblings) {
                const rect = sib.getBoundingClientRect();
                if (moveEvent.clientY >= rect.top && moveEvent.clientY <= rect.bottom) {
                  const midY = rect.top + rect.height / 2;
                  if (moveEvent.clientY < midY) {
                    if (placeholder.nextSibling !== sib) {
                      exerciseList.insertBefore(placeholder, sib);
                    }
                  } else {
                    if (placeholder !== sib.nextSibling) {
                      exerciseList.insertBefore(placeholder, sib.nextSibling);
                    }
                  }
                  break;
                }
              }
            }
          }
        };

        const onPointerUp = async () => {
          window.removeEventListener("pointermove", onPointerMove);
          window.removeEventListener("pointerup", onPointerUp);
          window.removeEventListener("pointercancel", onPointerUp);

          if (isDragging && placeholder) {
            exerciseList.insertBefore(item, placeholder);
            placeholder.remove();

            item.classList.remove("is-dragging");
            item.style.position = "";
            item.style.left = "";
            item.style.width = "";
            item.style.top = "";
            item.style.zIndex = "";

            if (navigator.vibrate) {
              try {
                navigator.vibrate(35);
              } catch (_) {}
            }

            const currentItems = Array.from(
              exerciseList.querySelectorAll(".exercise-manage-item"),
            );
            const newOrderedIds = currentItems
              .map((el) => parseInt(el.dataset.id, 10))
              .filter((id) => !isNaN(id));

            await saveExercisesOrder(newOrderedIds);
          }
        };

        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);
        window.addEventListener("pointercancel", onPointerUp);
      });

      // Keyboard support for reordering with ArrowUp and ArrowDown
      exerciseList.addEventListener("keydown", async (e) => {
        const handle = e.target.closest(".drag-handle");
        if (!handle) return;

        if (e.key === "ArrowUp") {
          e.preventDefault();
          const item = handle.closest(".exercise-manage-item");
          const prev = item.previousElementSibling;
          if (prev && prev.classList.contains("exercise-manage-item")) {
            exerciseList.insertBefore(item, prev);
            handle.focus();
            const currentItems = Array.from(
              exerciseList.querySelectorAll(".exercise-manage-item"),
            );
            const newOrderedIds = currentItems
              .map((el) => parseInt(el.dataset.id, 10))
              .filter((id) => !isNaN(id));
            await saveExercisesOrder(newOrderedIds);
            if (navigator.vibrate) {
              try {
                navigator.vibrate(20);
              } catch (_) {}
            }
          }
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          const item = handle.closest(".exercise-manage-item");
          const next = item.nextElementSibling;
          if (next && next.classList.contains("exercise-manage-item")) {
            exerciseList.insertBefore(item, next.nextElementSibling);
            handle.focus();
            const currentItems = Array.from(
              exerciseList.querySelectorAll(".exercise-manage-item"),
            );
            const newOrderedIds = currentItems
              .map((el) => parseInt(el.dataset.id, 10))
              .filter((id) => !isNaN(id));
            await saveExercisesOrder(newOrderedIds);
            if (navigator.vibrate) {
              try {
                navigator.vibrate(20);
              } catch (_) {}
            }
          }
        }
      });
    };

    setupDragAndDrop();

    initExercises.initialized = true;
  }
}

export function manageExercises() {
  renderExerciseManagementList();
  renderPlateList();
}

const renderPlateList = async () => {
  const plates = await db.plates.orderBy("weight").reverse().toArray();
  plateList.replaceChildren();

  if (plates.length === 0) {
    plateList.innerHTML =
      '<p style="text-align: center; color: var(--secondary-color); margin-bottom: 1rem;">No plates added yet.</p>';
    return;
  }

  plates.forEach((p) => {
    const item = document.createElement("article");
    item.classList.add("exercise-list-item");
    item.innerHTML = `
            <div>
                <div class="exercise-info" style="flex-direction: row; gap: 0.75rem; align-items: center;">
                    <div style="width: 16px; height: 16px; border-radius: 4px; background-color: ${p.color || "#cfcfcf"}; box-shadow: 0 0 2px rgba(255,255,255,0.4);"></div>
                    <strong>${p.weight} kg</strong>
                    <span style="color: var(--secondary-color); font-size: 0.9rem;">${p.amount} plates</span>
                </div>
                <div class="button-group">
                    <button class="icon-btn delete-btn delete-plate-btn" data-id="${p.id}" style="padding: 0.25rem;">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            <line x1="10" y1="11" x2="10" y2="17"></line>
                            <line x1="14" y1="11" x2="14" y2="17"></line>
                        </svg>
                    </button>
                </div>
            </div>
        `;
    plateList.appendChild(item);
  });
};

const renderExerciseManagementList = async () => {
  const exercises = await getOrderedExercises();
  exerciseList.replaceChildren();
  exercises.forEach((ex) => {
    const item = document.createElement("article");
    item.classList.add("exercise-list-item", "exercise-manage-item");
    item.dataset.id = ex.id;
    const barWeight = ex.barWeight !== undefined ? ex.barWeight : 10;
    const category = ex.category || "barbell";
    const isExpanded = expandedExerciseIds.has(ex.id);

    const card = document.createElement("div");
    card.className = "exercise-manage-card";

    // Header row: Drag handle, Exercise name & badge on left, History & Expand toggle on right
    const headerRow = document.createElement("div");
    headerRow.className = "exercise-manage-header";

    const dragHandle = document.createElement("button");
    dragHandle.className = "icon-btn drag-handle";
    dragHandle.type = "button";
    dragHandle.dataset.id = ex.id;
    dragHandle.setAttribute("aria-label", `Reorder ${ex.name}`);
    dragHandle.setAttribute("title", "Drag or use Up/Down arrow keys to reorder");
    dragHandle.innerHTML = `
      <svg class="drag-handle-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="9" cy="5" r="1.75"/>
        <circle cx="15" cy="5" r="1.75"/>
        <circle cx="9" cy="12" r="1.75"/>
        <circle cx="15" cy="12" r="1.75"/>
        <circle cx="9" cy="19" r="1.75"/>
        <circle cx="15" cy="19" r="1.75"/>
      </svg>`;
    headerRow.appendChild(dragHandle);

    const titleGroup = document.createElement("div");
    titleGroup.className = "exercise-manage-title-group";

    const nameEl = document.createElement("strong");
    nameEl.className = "exercise-manage-name";
    nameEl.textContent = ex.name;
    titleGroup.appendChild(nameEl);

    const badge = document.createElement("span");
    badge.className = `exercise-badge badge-${category}`;
    badge.textContent = getCategoryBadgeLabel(category, barWeight);
    titleGroup.appendChild(badge);

    headerRow.appendChild(titleGroup);

    const headerActions = document.createElement("div");
    headerActions.className = "exercise-header-actions";

    const viewBtn = document.createElement("button");
    viewBtn.className = "btn view-history-btn";
    viewBtn.dataset.name = ex.name;
    viewBtn.setAttribute("aria-label", `View stats for ${ex.name}`);
    viewBtn.setAttribute("title", "View stats & history");
    viewBtn.innerHTML = `
      <svg class="stats-icon" xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
        <line x1="18" y1="20" x2="18" y2="10"></line>
        <line x1="12" y1="20" x2="12" y2="4"></line>
        <line x1="6" y1="20" x2="6" y2="14"></line>
      </svg>
      <span>Stats</span>`;
    headerActions.appendChild(viewBtn);

    const toggleBtn = document.createElement("button");
    toggleBtn.className = "icon-btn toggle-details-btn";
    toggleBtn.setAttribute("type", "button");
    toggleBtn.setAttribute("aria-label", isExpanded ? "Collapse settings" : "Expand settings");
    toggleBtn.setAttribute("aria-expanded", isExpanded ? "true" : "false");
    toggleBtn.innerHTML = `
      <svg class="chevron-icon" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="6 9 12 15 18 9"></polyline>
      </svg>`;
    headerActions.appendChild(toggleBtn);

    headerRow.appendChild(headerActions);
    card.appendChild(headerRow);

    // Collapsible Drawer for settings
    const drawer = document.createElement("div");
    drawer.className = `exercise-details-drawer ${isExpanded ? "expanded" : ""}`;

    const drawerContent = document.createElement("div");
    drawerContent.className = "exercise-details-content";

    // Controls row: Category and Bar weight selections + Delete button
    const controlsRow = document.createElement("div");
    controlsRow.className = "exercise-manage-controls";

    const controlsLeft = document.createElement("div");
    controlsLeft.className = "exercise-manage-controls-left";

    const catDiv = document.createElement("div");
    catDiv.className = "category-selection";

    const catLabel = document.createElement("label");
    catLabel.textContent = "Type: ";
    catLabel.className = "control-label";
    catDiv.appendChild(catLabel);

    const catSelect = document.createElement("select");
    catSelect.className = "category-select";
    catSelect.dataset.id = ex.id;
    catSelect.setAttribute("aria-label", "Exercise category");
    [
      { value: "barbell", label: "Barbell" },
      { value: "auxiliary", label: "Auxiliary" },
      { value: "bodyweight", label: "Bodyweight" },
    ].forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat.value;
      opt.textContent = cat.label;
      if (category === cat.value) opt.selected = true;
      catSelect.appendChild(opt);
    });
    catDiv.appendChild(catSelect);
    controlsLeft.appendChild(catDiv);

    const barDiv = document.createElement("div");
    barDiv.className = "bar-selection";
    if (category !== "barbell") {
      barDiv.style.display = "none";
    }

    const barLabel = document.createElement("label");
    barLabel.textContent = "Bar: ";
    barLabel.className = "control-label";
    barDiv.appendChild(barLabel);

    const barSelect = document.createElement("select");
    barSelect.className = "bar-weight-select";
    barSelect.dataset.id = ex.id;
    barSelect.setAttribute("aria-label", "Bar weight");
    [0, 2, 8, 10, 20].forEach((w) => {
      const opt = document.createElement("option");
      opt.value = w;
      opt.textContent = `${w} kg`;
      if (barWeight === w) opt.selected = true;
      barSelect.appendChild(opt);
    });
    barDiv.appendChild(barSelect);
    controlsLeft.appendChild(barDiv);
    controlsRow.appendChild(controlsLeft);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "icon-btn delete-btn delete-exercise-btn";
    deleteBtn.dataset.id = ex.id;
    deleteBtn.setAttribute("aria-label", "Delete exercise");
    deleteBtn.setAttribute("title", "Delete exercise");
    deleteBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>`;
    controlsRow.appendChild(deleteBtn);

    drawerContent.appendChild(controlsRow);
    drawer.appendChild(drawerContent);
    card.appendChild(drawer);

    item.appendChild(card);
    exerciseList.appendChild(item);
  });
};

const renderChart = async (exerciseName) => {
  // Lazy load Chart.js and plugins
  try {
    await loadScript("./chart.min.js");
    // Load time adapter and zoom plugin from CDN
    await loadScript(
      "https://cdn.jsdelivr.net/npm/chartjs-adapter-date-fns/dist/chartjs-adapter-date-fns.bundle.min.js",
    );
    await loadScript(
      "https://cdn.jsdelivr.net/npm/chartjs-plugin-zoom/dist/chartjs-plugin-zoom.min.js",
    );
    await loadScript(
      "https://cdn.jsdelivr.net/npm/chartjs-plugin-annotation@2/dist/chartjs-plugin-annotation.min.js",
    );
  } catch (e) {
    console.error("Failed to load chart libraries", e);
    alert("Failed to load chart library.");
    return;
  }

  const exerciseData = await db.exercises.get({ name: exerciseName });
  const goalWeight =
    exerciseData && exerciseData.goalWeight ? exerciseData.goalWeight : null;
  currentChartExercise = exerciseName;
  if (goalWeightInput) {
    goalWeightInput.value = goalWeight || "";
  }

  // Stream workouts via cursor — avoids loading entire array into RAM
  const dailyMaxMap = new Map();
  const daily1RMMap = new Map();
  const dailyVolumeMap = new Map();

  await db.workouts.orderBy("date").each((w) => {
    const exerciseSets = w.exercises.filter((ex) => ex.exercise === exerciseName);
    if (exerciseSets.length === 0) return;
    const maxWeight = Math.max(...exerciseSets.map((ex) => parseFloat(ex.weight)));
    const max1RM = Math.max(
      ...exerciseSets.map((ex) => ex.est1RM || calculate1RM(ex.weight, ex.reps)),
    );
    const totalVolume = exerciseSets.reduce(
      (sum, ex) => sum + calculateVolume(ex.weight, ex.sets, ex.reps), 0
    );

    const dateKey = new Date(w.date).setHours(0, 0, 0, 0);
    if (!dailyMaxMap.has(dateKey) || dailyMaxMap.get(dateKey) < maxWeight) {
      dailyMaxMap.set(dateKey, maxWeight);
    }
    if (!daily1RMMap.has(dateKey) || daily1RMMap.get(dateKey) < max1RM) {
      daily1RMMap.set(dateKey, max1RM);
    }
    // Accumulate volume for the same day (multiple sessions)
    dailyVolumeMap.set(dateKey, (dailyVolumeMap.get(dateKey) || 0) + totalVolume);
  });

  let exerciseHistory = Array.from(dailyMaxMap.entries())
    .map(([time, weight]) => ({ x: time, y: weight }))
    .sort((a, b) => a.x - b.x);

  let est1RMHistory = Array.from(daily1RMMap.entries())
    .map(([time, rm]) => ({ x: time, y: rm }))
    .sort((a, b) => a.x - b.x);

  let volumeHistory = Array.from(dailyVolumeMap.entries())
    .map(([time, vol]) => ({ x: time, y: vol }))
    .sort((a, b) => a.x - b.x);

  // Apply time range filter
  if (currentTimeRange !== "ALL") {
    const now = new Date();
    let cutoff = new Date();
    if (currentTimeRange === "1M") cutoff.setMonth(now.getMonth() - 1);
    else if (currentTimeRange === "3M") cutoff.setMonth(now.getMonth() - 3);
    else if (currentTimeRange === "6M") cutoff.setMonth(now.getMonth() - 6);
    else if (currentTimeRange === "1Y") cutoff.setFullYear(now.getFullYear() - 1);
    
    const cutoffTime = cutoff.getTime();
    exerciseHistory = exerciseHistory.filter(d => d.x >= cutoffTime);
    est1RMHistory = est1RMHistory.filter(d => d.x >= cutoffTime);
    volumeHistory = volumeHistory.filter(d => d.x >= cutoffTime);
  }

  // Update change stats summary badge
  const statsSummaryEl = document.getElementById("chart-stats-summary");
  const changeBadgeEl = document.getElementById("chart-change-badge");
  const countBadgeEl = document.getElementById("chart-count-badge");
  const changePeriodEl = document.getElementById("chart-change-period");

  if (statsSummaryEl && changeBadgeEl && changePeriodEl) {
    const totalCount = exerciseHistory.length;

    // Calculate time span in weeks for selected horizon
    let totalWeeks = 1;
    const now = Date.now();
    const msPerWeek = 7 * 24 * 60 * 60 * 1000;

    if (currentTimeRange !== "ALL") {
      let cutoff = new Date();
      if (currentTimeRange === "1M") cutoff.setMonth(new Date().getMonth() - 1);
      else if (currentTimeRange === "3M") cutoff.setMonth(new Date().getMonth() - 3);
      else if (currentTimeRange === "6M") cutoff.setMonth(new Date().getMonth() - 6);
      else if (currentTimeRange === "1Y") cutoff.setFullYear(new Date().getFullYear() - 1);
      totalWeeks = Math.max(0.1, (now - cutoff.getTime()) / msPerWeek);
    } else if (totalCount >= 1) {
      const firstTime = exerciseHistory[0].x;
      totalWeeks = Math.max(1, (now - firstTime) / msPerWeek);
    }

    const weeklyAvg = (totalCount / totalWeeks).toFixed(1);

    if (countBadgeEl) {
      countBadgeEl.textContent = `${totalCount} ${totalCount === 1 ? "exercise" : "exercises"} (${weeklyAvg}/wk)`;
    }

    if (totalCount >= 2) {
      const startWeight = exerciseHistory[0].y;
      const endWeight = exerciseHistory[totalCount - 1].y;
      const diffKg = endWeight - startWeight;
      const diffPct = startWeight > 0 ? (diffKg / startWeight) * 100 : 0;

      const sign = diffKg > 0 ? "+" : "";
      const formattedKg = `${sign}${diffKg.toFixed(1)} kg`;
      const formattedPct = `${sign}${diffPct.toFixed(1)}%`;

      changeBadgeEl.textContent = `${formattedKg} (${formattedPct})`;
      changeBadgeEl.className = "stat-badge " + (diffKg > 0 ? "positive" : diffKg < 0 ? "negative" : "neutral");

      const rangeLabels = {
        "1M": "past month",
        "3M": "past 3 months",
        "6M": "past 6 months",
        "1Y": "past year",
        "ALL": "all time",
      };
      changePeriodEl.textContent = `over ${rangeLabels[currentTimeRange] || "selected timeline"}`;
      statsSummaryEl.classList.remove("hidden");
    } else if (totalCount === 1) {
      changeBadgeEl.textContent = "0.0 kg (0.0%)";
      changeBadgeEl.className = "stat-badge neutral";
      changePeriodEl.textContent = "single entry in selected timeline";
      statsSummaryEl.classList.remove("hidden");
    } else {
      statsSummaryEl.classList.add("hidden");
    }
  }

  if (chart) {
    chart.destroy();
  }

  chartTitle.textContent = `${exerciseName} - Weight History`;

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      // Index mode: tapping anywhere in a vertical band shows the tooltip,
      // far more reliable than requiring a precise point hit on mobile.
      mode: "index",
      intersect: false,
    },
    scales: {
      y: {
        // beginAtZero: false lets the chart zoom in on actual data range so
        // even small progress is visible rather than dwarfed by a 0 baseline.
        beginAtZero: false,
        grace: "5%",
        grid: {
          color: "rgba(255, 255, 255, 0.08)",
        },
        ticks: {
          color: "#99aab5",
          font: { size: 12 },
          maxTicksLimit: 6,
        }
      },
      x: {
        type: "time",
        time: {
          // Let Chart.js pick the best unit (day/week/month) automatically
          // so the x-axis is never overcrowded on mobile.
          tooltipFormat: "PP",
          displayFormats: {
            day: "d MMM",
            week: "d MMM",
            month: "MMM yy",
          },
        },
        grid: {
          color: "rgba(255, 255, 255, 0.08)",
        },
        ticks: {
          color: "#99aab5",
          font: { size: 11 },
          // Limit tick count so dates never overlap on a narrow phone screen.
          autoSkip: true,
          maxTicksLimit: 6,
          maxRotation: 0,   // Never rotate labels — keeps axis clean.
          minRotation: 0,
        }
      },
      yVolume: {
        position: "right",
        beginAtZero: true,
        grace: "10%",
        grid: {
          drawOnChartArea: false,
        },
        ticks: {
          color: "rgba(51, 153, 255, 0.4)",
          font: { size: 11 },
          maxTicksLimit: 5,
          callback: function(value) {
            return value >= 1000 ? (value / 1000).toFixed(1) + 't' : value + 'kg';
          },
        },
        title: {
          display: true,
          text: 'Volume',
          color: 'rgba(51, 153, 255, 0.4)',
          font: { size: 10 },
        },
      },
    },
    plugins: {
      legend: {
        display: true,
        labels: {
          color: "#99aab5",
          font: { size: 11 },
          boxWidth: 12,
        },
      },
      annotation: {
        annotations: goalWeight
          ? {
              goalLine: {
                type: "line",
                yMin: goalWeight,
                yMax: goalWeight,
                borderColor: "rgba(255, 159, 64, 1)",
                borderWidth: 2,
                borderDash: [5, 5],
                label: {
                  display: true,
                  content: `Goal: ${goalWeight} kg`,
                  position: "start",
                  backgroundColor: "rgba(255, 159, 64, 0.85)",
                  color: "#fff",
                  font: { size: 11, weight: "bold" },
                  padding: { x: 6, y: 3 },
                  borderRadius: 4,
                },
              },
            }
          : {},
      },
      zoom: {
        pan: {
          enabled: true,
          mode: "x",
          // Raised from 5 → 10 so vertical page scrolls don't accidentally
          // trigger a chart pan on mobile.
          threshold: 10,
        },
        zoom: {
          wheel: { enabled: true },
          pinch: { enabled: true },
          mode: "x",
        },
      },
    },
  };

  const ctx = document.getElementById("exercise-chart").getContext("2d");
  chart = new Chart(ctx, {
    type: "line",
    data: {
      datasets: [
        {
          label: "Weight (kg)",
          data: exerciseHistory,
          borderColor: "#3399ff",
          backgroundColor: "rgba(51, 153, 255, 0.15)",
          tension: 0.3,
          fill: true,
          // Smaller resting radius so dense points don't overlap;
          // large hover radius for easy fat-finger tapping.
          pointRadius: 4,
          pointHoverRadius: 12,
          pointBackgroundColor: "#3399ff",
          pointHoverBackgroundColor: "#fff",
          pointBorderWidth: 0,
          pointHoverBorderWidth: 2,
          pointHoverBorderColor: "#3399ff",
          borderWidth: 2.5,
          order: 0,
        },
        {
          label: "Est. 1RM (kg)",
          data: est1RMHistory,
          borderColor: "#ffd700",
          borderDash: [4, 4],
          backgroundColor: "rgba(255, 215, 0, 0.05)",
          tension: 0.3,
          fill: false,
          pointRadius: 3,
          pointHoverRadius: 10,
          pointBackgroundColor: "#ffd700",
          pointHoverBackgroundColor: "#fff",
          pointBorderWidth: 0,
          pointHoverBorderWidth: 2,
          pointHoverBorderColor: "#ffd700",
          borderWidth: 2,
          order: 0,
        },
        {
          label: "Volume (kg)",
          type: "bar",
          data: volumeHistory,
          yAxisID: "yVolume",
          backgroundColor: "rgba(51, 153, 255, 0.18)",
          borderColor: "rgba(51, 153, 255, 0.3)",
          borderWidth: 1,
          borderRadius: 3,
          barPercentage: 0.6,
          categoryPercentage: 0.8,
          order: 1,
        },
      ],
    },
    options: options,
  });

  exercisesView.hidden = true;
  chartView.hidden = false;
};
