'use strict';
const exercises = [
  ['Tu nombre', ["What's your name?"], ['My name is Valentino.']],
  ['Tu edad', ['How old are you?'], ["I'm nine years old."]],
  ['Dónde vivís', ['Where do you live?'], ['I live in Argentina.']],
  ['Cómo estás', ['How are you today?'], ["I'm fine, thank you. And you?"]],
  ['Hermanos y hermanas', ['Have you got any brothers or sisters?'], ["Yes, I have. I've got one sister.", "No, I haven't."], [], ['Sí', 'No']],
  ['Mascotas', ['Have you got a pet?'], ["Yes, I have. I've got a dog.", "No, I haven't."], [], ['Sí', 'No']],
  ['Su nombre', ["What's his name?", "What's her name?", "What's its name?"], ['His name is Tom.', 'Her name is Emma.', 'Its name is Coco.'], ['His', 'Her', 'Its']],
  ['Tu mochila', ['What colour is your bag?'], ["It's blue."]],
  ['Tu ropa', ['What are you wearing today?'], ["I'm wearing a T-shirt and jeans."]],
  ['Dónde está', ['Where is the book?', 'Where is the pen?'], ["It's on the table.", "It's in the bag.", "It's under the chair.", "It's next to the book."], ['Book', 'Pen'], ['On', 'In', 'Under', 'Next to']],
  ['Las sillas', ['How many chairs are there?'], ['There are two chairs.', 'There is one chair.'], [], ['Más de una', 'Una']],
  ['La araña', ['How many legs has a spider got?'], ["It's got eight legs."]],
  ['Tus favoritos', ["What's your favourite animal?", "What's your favourite colour?"], ['My favourite animal is a dog.', 'My favourite colour is green.'], ['Animal', 'Colour']],
  ['Qué día es hoy', ['What day is it today?'], ['Today is Monday.']],
  ['Tu día favorito', ["What's your favourite day?"], ['My favourite day is Saturday.']]
];
const el = id => document.getElementById(id);
let index = 0;
let questionVariant = 0;
let answerVariant = 0;
let slow = false;
const completed = new Set();
const clips = new Map();
const availableClip = key => clips.get(key) ?? publishedClips[key];
const clipKey = (kind, variant, exercise = index) => exercise === 0 && kind === 'a'
  ? '0-a-valentino' : `${exercise}-${kind}-${variant}`;
const words = phrase => phrase.trim().split(/\s+/);
let playback;
let playbackVersion = 0;
const db = new Promise((resolve, reject) => {
  const request = indexedDB.open('ingles-con-cuki', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('clips');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
db.then(database => {
  const cursor = database.transaction('clips').objectStore('clips').openCursor();
  cursor.onsuccess = () => {
    const entry = cursor.result;
    if (entry) {
      clips.set(entry.key, entry.value);
      entry.continue();
    } else updateAudio();
  };
}).catch(() => updateAudio());

function phraseInto(node, phrase) {
  node.replaceChildren();
  words(phrase).forEach((word, i) => {
    if (i) node.append(' ');
    const span = document.createElement('span');
    span.textContent = word;
    node.append(span);
  });
}

function updateAudio() {
  el('questionPlay').hidden = !availableClip(clipKey('q', questionVariant));
  el('answerPlay').hidden = !availableClip(clipKey('a', answerVariant));
  el('speed').hidden = el('questionPlay').hidden && el('answerPlay').hidden;
  el('audioNote').textContent = '';
}

function stopPlayback() {
  playbackVersion++;
  if (playback) {
    playback.audio.pause();
    if (playback.objectURL) URL.revokeObjectURL(playback.objectURL);
    playback.button.innerHTML = playback.label;
    playback = undefined;
  }
  document.querySelectorAll('.active-word').forEach(word => word.classList.remove('active-word'));
}

async function play(kind) {
  const key = clipKey(kind, kind === 'q' ? questionVariant : answerVariant);
  const sameClip = playback?.key === key;
  stopPlayback();
  const clip = availableClip(key);
  if (sameClip || !clip) return;
  const version = playbackVersion;
  const objectURL = clip.blob ? URL.createObjectURL(clip.blob) : undefined;
  const audio = new Audio(objectURL ?? clip.src);
  audio.playbackRate = slow ? 0.75 : 1;
  const node = el(kind === 'q' ? 'question' : 'answer');
  const button = el(kind === 'q' ? 'questionPlay' : 'answerPlay');
  playback = { audio, objectURL, key, button, label: button.innerHTML };
  button.textContent = '■  Detener';
  audio.onended = () => { if (version === playbackVersion) stopPlayback(); };
  try {
    await audio.play();
    if (version !== playbackVersion) return;
    const tick = () => {
      if (version !== playbackVersion) return;
      const active = clip.times.findLastIndex(time => audio.currentTime >= time);
      Array.from(node.children).forEach((span, i) => span.classList.toggle('active-word', i === active));
      requestAnimationFrame(tick);
    };
    tick();
  } catch {
    if (version !== playbackVersion) return;
    stopPlayback();
    el('audioNote').textContent = 'El navegador no pudo reproducir este archivo de audio.';
  }
}

function makeVariants(container, labels, active, onSelect) {
  el(container).replaceChildren(...(labels || []).map((label, i) => {
    const button = document.createElement('button');
    button.className = 'secondary';
    button.textContent = label;
    button.setAttribute('aria-pressed', i === active);
    button.onclick = () => {
      stopPlayback();
      onSelect(i);
      showPhrases();
      el(container).children[i]?.focus();
    };
    return button;
  }));
}

function showPhrases() {
  const [, questions, answers, questionLabels, answerLabels] = exercises[index];
  phraseInto(el('question'), questions[questionVariant]);
  phraseInto(el('answer'), answers[answerVariant]);
  makeVariants('variants', questionLabels, questionVariant, value => {
    questionVariant = value;
    if (questions.length === answers.length) answerVariant = value;
  });
  makeVariants('answerVariants', answerLabels, answerVariant, value => { answerVariant = value; });
  updateAudio();
}

function updateProgress() {
  el('progressCount').textContent = `${completed.size} / ${exercises.length}`;
  el('progress').value = completed.size;
  const picker = el('questionPicker');
  [...picker.options].forEach((option, i) => {
    option.textContent = `${i + 1}. ${exercises[i][0]}${completed.has(i) ? ' ✓' : ''}`;
  });
  picker.selectedIndex = index;

}

function goTo(target, focus = false) {
  stopPlayback();
  index = target;
  questionVariant = 0;
  answerVariant = 0;
  el('topic').textContent = exercises[index][0];
  el('count').textContent = `Pregunta ${index + 1} de ${exercises.length}`;
  el('answerPanel').hidden = true;
  setCuki(false);
  el('reveal').setAttribute('aria-expanded', 'false');
  el('reveal').textContent = 'Ver ejemplo';
  el('reveal').className = 'primary';
  el('next').className = 'secondary';
  el('finish').hidden = true;
  el('previous').disabled = index === 0;
  el('next').textContent = index === exercises.length - 1 ? 'Terminar' : 'Siguiente';
  showPhrases();
  updateProgress();
  if (focus) {
    el('topic').tabIndex = -1;
    el('topic').focus();
  }
}

exercises.forEach(([topic], i) => el('questionPicker').add(new Option(topic, i)));
el('questionPicker').onchange = event => {
  el('options').open = false;
  goTo(Number(event.target.value), true);
};
el('questionPlay').onclick = () => play('q');
el('answerPlay').onclick = () => play('a');
el('speed').onclick = () => {
  slow = !slow;
  el('speed').textContent = slow ? 'Audio más lento' : 'Audio a velocidad normal';
  el('speed').setAttribute('aria-pressed', slow);
  if (playback) playback.audio.playbackRate = slow ? 0.75 : 1;
};
el('reveal').onclick = () => {
  const opening = el('answerPanel').hidden;
  if (!opening && playback?.button === el('answerPlay')) stopPlayback();
  el('answerPanel').hidden = !opening;
  setCuki(opening);
  el('reveal').setAttribute('aria-expanded', opening);
  el('reveal').textContent = opening ? 'Ocultar ejemplo' : 'Ver ejemplo';
  el('reveal').className = opening ? 'secondary' : 'primary';
  el('next').className = opening ? 'primary' : 'secondary';
  updateAudio();
};
el('previous').onclick = () => goTo(index - 1, true);
el('next').onclick = () => {
  completed.add(index);
  if (index < exercises.length - 1) {
    goTo(index + 1, true);
  } else {
    updateProgress();
    const finish = el('finish');
    finish.textContent = completed.size === exercises.length
      ? '¡Muy bien, Valentino! Practicaste las 15 preguntas.'
      : `¡Muy bien, Valentino! Practicaste ${completed.size} de ${exercises.length} preguntas.`;
    finish.hidden = false;
    finish.tabIndex = -1;
    finish.focus();
  }
};

const heroCuki = document.querySelector(".hero-art img");
function setCuki(celebrate) {
  heroCuki.src = celebrate ? "cuki-festeja.png" : "cuki.png";
  heroCuki.alt = celebrate ? "Cuki festeja con las patas levantadas" : "Cuki sonríe con los brazos abiertos";
}
const studio = el('studio');
const selector = el('clip');
const editor = el('editorAudio');
let editorBlob;
let editorURL;
let recorder;
let studioSession = 0;
let timingIndex = null;

function loadEditor(clip) {
  editor.pause();
  if (editorURL) URL.revokeObjectURL(editorURL);
  editor.removeAttribute('src');
  editor.playbackRate = 1;
  editorBlob = clip?.blob;
  editorURL = editorBlob ? URL.createObjectURL(editorBlob) : undefined;
  el('timing').hidden = !editorBlob;
  if (editorURL) editor.src = editorURL;
  timingIndex = null;
  el('manualTiming').open = false;
  const phrase = selector.selectedOptions[0].dataset.phrase;
  phraseInto(el('studioPhrase'), phrase);
  el('cues').replaceChildren(...words(phrase).map((word, i) => {
    const label = document.createElement('label');
    label.textContent = word;
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.step = '0.01';
    input.value = clip?.times?.[i] ?? '';
    label.append(input);
    return label;
  }));
  el('studioStatus').textContent = clip?.times ? 'Audio guardado en este navegador.' : '';
  updateTiming();
}

const cueInputs = () => [...el('cues').querySelectorAll('input')];
const cueTimes = () => cueInputs().map(input => input.valueAsNumber);
const validTimes = times => times.every((time, i) => Number.isFinite(time)
  && time >= 0 && time < editor.duration && (i === 0 || time > times[i - 1]));

function updateTiming() {
  const inputs = cueInputs();
  const synced = validTimes(cueTimes());
  const marking = timingIndex !== null;
  el('tap').textContent = marking
    ? `Marcar «${inputs[timingIndex].parentElement.firstChild.textContent}»`
    : synced ? 'Volver a marcar' : 'Empezar a marcar';
  el('tap').disabled = editor.readyState < 1 || !!editor.error;
  el('stopSync').hidden = !marking;
  el('previewSync').hidden = marking || !synced;
  el('save').disabled = marking || editor.readyState < 1 || !!editor.error;
  el('save').textContent = synced ? 'Guardar audio con resaltado' : 'Guardar solo audio';
  el('syncStatus').textContent = marking
    ? `${timingIndex} de ${inputs.length} palabras marcadas`
    : synced ? 'Todas las palabras están marcadas.' : 'Podés guardar el audio ahora y marcar las palabras más tarde.';
}

function paintEditor() {
  const active = timingIndex ?? cueTimes().findLastIndex(time => editor.currentTime >= time);
  Array.from(el('studioPhrase').children).forEach((word, i) => word.classList.toggle('active-word', i === active));
}

el('openStudio').onclick = () => {
  el('options').open = false;
  stopPlayback();
  selector.replaceChildren();
  exercises.forEach(([topic, questions, answers], exercise) => {
    const group = document.createElement('optgroup');
    group.label = `${exercise + 1}. ${topic}`;
    [[questions, 'q', 'Pregunta'], [answers, 'a', 'Respuesta']].forEach(([phrases, kind, title]) => {
      phrases.forEach((phrase, i) => {
        const key = clipKey(kind, i, exercise);
        const option = new Option(`${clips.has(key) ? '✓ ' : ''}${title} · ${phrase}`, key);
        option.dataset.phrase = phrase;
        group.append(option);
      });
    });
    selector.append(group);
  });
  selector.value = el('answerPanel').hidden ? clipKey('q', questionVariant) : clipKey('a', answerVariant);
  loadEditor(clips.get(selector.value));
  studio.showModal();
};
selector.onchange = () => {
  studioSession++;
  loadEditor(clips.get(selector.value));
};
studio.onclose = () => {
  studioSession++;
  if (recorder?.state === 'recording') recorder.stop();
  editor.pause();
  if (editorURL) URL.revokeObjectURL(editorURL);
  editorURL = undefined;
};

el('file').onchange = ({ target }) => {
  const file = target.files[0];
  if (file) loadEditor({ blob: file });
  target.value = '';
};
editor.onerror = () => {
  if (editorURL) {
    timingIndex = null;
    updateTiming();
    el('studioStatus').textContent = 'No se pudo abrir el archivo. Probá con un MP3 o WAV.';
  }
};

el('record').onclick = async () => {
  if (recorder?.state === 'recording') {
    recorder.stop();
    return;
  }
  const session = studioSession;
  let stream;
  el('record').disabled = true;
  try {
    editor.pause();
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (session !== studioSession || !studio.open) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const activeRecorder = new MediaRecorder(stream);
    const chunks = [];
    recorder = activeRecorder;
    activeRecorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    activeRecorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop());
      recorder = undefined;
      selector.disabled = el('file').disabled = false;
      el('record').textContent = 'Grabar con micrófono';
      if (session === studioSession && studio.open && chunks.length) {
        loadEditor({ blob: new Blob(chunks, { type: activeRecorder.mimeType }) });
      }
    };
    activeRecorder.start();
    selector.disabled = el('file').disabled = true;
    el('record').textContent = 'Detener grabación';
    el('studioStatus').textContent = 'Grabando… Leé la frase en voz alta.';
  } catch {
    stream?.getTracks().forEach(track => track.stop());
    el('studioStatus').textContent = 'No se pudo acceder al micrófono. También podés cargar un archivo.';
  } finally {
    el('record').disabled = false;
  }
};

editor.onloadedmetadata = updateTiming;
editor.ondurationchange = updateTiming;
editor.ontimeupdate = paintEditor;
editor.onended = () => {
  if (timingIndex !== null) {
    timingIndex = null;
    updateTiming();
    el('syncStatus').textContent = 'Terminó el audio. Podés volver a marcar desde el principio.';
  }
  el('studioPhrase').querySelector('.active-word')?.classList.remove('active-word');
};
el('cues').oninput = () => {
  updateTiming();
  paintEditor();
};
el('tap').onclick = async () => {
  if (editor.readyState < 1 || editor.error) return;
  const inputs = cueInputs();
  if (timingIndex === null) {
    editor.currentTime = 0;
    editor.playbackRate = 0.65;
    inputs.forEach(input => { input.value = ''; });
    timingIndex = 0;
    updateTiming();
    paintEditor();
    try { await editor.play(); } catch {
      timingIndex = null;
      updateTiming();
      el('syncStatus').textContent = 'No se pudo reproducir el audio.';
    }
    return;
  }
  if (editor.paused) {
    await editor.play().catch(() => {});
    return;
  }
  inputs[timingIndex++].value = editor.currentTime.toFixed(2);
  if (timingIndex === inputs.length) {
    timingIndex = null;
    editor.pause();
  }
  updateTiming();
  paintEditor();
};

el('stopSync').onclick = () => {
  editor.pause();
  timingIndex = null;
  editor.currentTime = 0;
  updateTiming();
  paintEditor();
  el('tap').focus();
};

el('previewSync').onclick = () => {
  editor.currentTime = 0;
  editor.playbackRate = 1;
  editor.play().catch(() => {
    el('syncStatus').textContent = 'No se pudo reproducir el audio.';
  });
};

el('save').onclick = async () => {
  const key = selector.value;
  if (!editorBlob || editor.error || editor.readyState < 1) {
    el('studioStatus').textContent = 'Esperá a que cargue el audio o elegí otro archivo.';
    return;
  }
  const candidate = cueTimes();
  const times = validTimes(candidate) ? candidate : [];
  const clip = { blob: editorBlob, times };
  const session = studioSession;
  try {
    const database = await db;
    await new Promise((resolve, reject) => {
      const tx = database.transaction('clips', 'readwrite');
      tx.oncomplete = resolve;
      tx.onerror = tx.onabort = () => reject(tx.error);
      tx.objectStore('clips').put(clip, key);
    });
    clips.set(key, clip);
    const option = [...selector.options].find(item => item.value === key);
    if (option && !option.textContent.startsWith('✓ ')) option.textContent = '✓ ' + option.textContent;
    updateAudio();
    if (session === studioSession) el('studioStatus').textContent = 'Audio guardado. Ya podés escucharlo en el ejercicio.';
  } catch {
    if (session === studioSession) el('studioStatus').textContent = 'El navegador no pudo guardar la grabación.';
  }
};
goTo(0);
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    completed.clear();
    if (studio.open) studio.close();
    goTo(0);
  }
});
