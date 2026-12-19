const state = {
  institutions: [],
  selectedInstitutionId: 'northfield-academy',
  selectedUserId: 'northfield-student',
  proposal: null,
};

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(payload.error || 'Request failed');
  }

  return response.json();
}

async function loadContext() {
  const context = await fetchJson(`/api/context?institutionId=${state.selectedInstitutionId}&userId=${state.selectedUserId}`);
  state.selectedInstitutionId = context.institution.id;
  state.selectedUserId = context.user ? context.user.id : context.defaultUserId;
  state.institutions = await fetchJson('/api/institutions');

  renderInstitutionSelector();
  renderUserSelector(context.users || []);
  renderHero();
  await Promise.all([loadTimetable(), loadNotifications(), loadChatDefaults()]);
}

async function loadChatDefaults() {
  const output = document.getElementById('chatOutput');
  output.innerHTML = '<div class="chat-message assistant">Lext is connected to the selected institution context. Ask about a timetable, change, or reminder.</div>';
}

function renderInstitutionSelector() {
  const element = document.getElementById('institutionSelect');
  element.innerHTML = '';

  state.institutions.institutions.forEach((institution) => {
    const option = document.createElement('option');
    option.value = institution.id;
    option.textContent = institution.name;
    if (institution.id === state.selectedInstitutionId) option.selected = true;
    element.appendChild(option);
  });
}

function renderUserSelector(users) {
  const element = document.getElementById('userSelect');
  element.innerHTML = '';

  users.forEach((user) => {
    const option = document.createElement('option');
    option.value = user.id;
    option.textContent = `${user.name} (${user.role})`;
    if (user.id === state.selectedUserId) option.selected = true;
    element.appendChild(option);
  });
}

function renderHero() {
  const title = document.getElementById('heroTitle');
  const selected = state.institutions.institutions.find((institution) => institution.id === state.selectedInstitutionId);
  title.textContent = selected ? `${selected.name} intelligence` : 'School intelligence';
}

async function loadTimetable() {
  const response = await fetchJson(`/api/timetable?institutionId=${state.selectedInstitutionId}&userId=${state.selectedUserId}`);
  const output = document.getElementById('timetableOutput');

  if (!response.lessons || !response.lessons.length) {
    output.innerHTML = '<div class="item">No lessons are available for this user.</div>';
    return;
  }

  output.innerHTML = response.lessons.slice(0, 4).map((lesson) => `
    <div class="item">
      <strong>${lesson.subject}</strong>
      ${new Date(lesson.starts_at).toLocaleDateString()} • ${new Date(lesson.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — ${new Date(lesson.ends_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}<br>
      ${lesson.teacher} • ${lesson.room}
    </div>
  `).join('');
}

async function loadNotifications() {
  const response = await fetchJson(`/api/notifications?institutionId=${state.selectedInstitutionId}&userId=${state.selectedUserId}`);
  const output = document.getElementById('notificationOutput');
  const items = [...(response.notifications || []), ...(response.reminders || [])];

  if (!items.length) {
    output.innerHTML = '<div class="item">No notifications are scheduled.</div>';
    return;
  }

  output.innerHTML = items.slice(0, 4).map((item) => `
    <div class="item">
      <strong>${item.type || 'notification'}</strong>
      ${item.message || item.subject || 'Message'}
    </div>
  `).join('');
}

async function handleChatSubmit(event) {
  event.preventDefault();
  const prompt = document.getElementById('chatPrompt').value.trim();
  if (!prompt) return;

  const output = document.getElementById('chatOutput');
  output.insertAdjacentHTML('beforeend', `<div class="chat-message user">${prompt}</div>`);

  const response = await fetchJson('/api/chat', {
    method: 'POST',
    body: JSON.stringify({ institutionId: state.selectedInstitutionId, userId: state.selectedUserId, prompt }),
  });

  output.insertAdjacentHTML('beforeend', `<div class="chat-message assistant">${response.answer}</div>`);
  document.getElementById('chatPrompt').value = '';
  await loadNotifications();
}

async function handleInstitutionChange() {
  state.selectedInstitutionId = document.getElementById('institutionSelect').value;
  const context = await fetchJson(`/api/context?institutionId=${state.selectedInstitutionId}`);
  state.selectedUserId = context.defaultUserId;
  renderUserSelector(context.users || []);
  renderHero();
  await Promise.all([loadTimetable(), loadNotifications()]);
}

async function handleUserChange() {
  state.selectedUserId = document.getElementById('userSelect').value;
  await Promise.all([loadTimetable(), loadNotifications()]);
}

async function handleOnboardingSubmit(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const payload = Object.fromEntries(form.entries());
  const response = await fetchJson('/api/institutions/onboarding', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  state.proposal = response;
  const output = document.getElementById('proposalOutput');
  output.classList.remove('empty-state');
  output.textContent = JSON.stringify(response, null, 2);
}

async function handleApproveConfig() {
  if (!state.proposal) {
    alert('Generate a proposal before approving it.');
    return;
  }

  const payload = {
    userId: state.selectedUserId,
    config: state.proposal.config,
  };

  const response = await fetchJson(`/api/institutions/${state.selectedInstitutionId}/approve`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const output = document.getElementById('proposalOutput');
  output.textContent = `Approved and saved: ${response.institution.name}`;
  await loadContext();
}

async function handlePrefsSubmit(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const payload = {
    institutionId: state.selectedInstitutionId,
    userId: state.selectedUserId,
    preferences: {
      language: form.get('language'),
      reminderWindowMinutes: Number(form.get('reminderWindowMinutes') || 30),
      communicationStyle: form.get('communicationStyle'),
    },
  };

  const response = await fetchJson('/api/preferences', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

  const output = document.getElementById('proposalOutput');
  output.classList.remove('empty-state');
  output.textContent = `Preference update saved for ${response.user.name}.`;
}

document.getElementById('institutionSelect').addEventListener('change', handleInstitutionChange);
document.getElementById('userSelect').addEventListener('change', handleUserChange);
document.getElementById('chatForm').addEventListener('submit', handleChatSubmit);
document.getElementById('onboardingForm').addEventListener('submit', handleOnboardingSubmit);
document.getElementById('approveConfigButton').addEventListener('click', handleApproveConfig);
document.getElementById('prefsForm').addEventListener('submit', handlePrefsSubmit);

loadContext().catch((error) => {
  console.error(error);
  document.getElementById('chatOutput').innerHTML = `<div class="chat-message assistant">${error.message}</div>`;
});
