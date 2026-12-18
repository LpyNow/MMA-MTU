(() => {
  const explorer = document.getElementById('benchmark-interactive');
  if (!explorer || typeof mmaMtuResults === 'undefined') return;

  const recognition = 'Recognition';
  const temporal = 'Temporal Reasoning';
  const grounding = 'Grounding';
  const detection = 'Detection';
  const description = 'Description';
  const descriptionMetrics = ['CLIPScore', 'BLEU-4', 'CIDEr-D', 'BLEURT', 'EMScore', 'Label accuracy', 'Temporal IoU'];
  const f1 = 'F1 at tIoU 0.50';
  const averageRecall = 'Average R@1';
  const averagePrecision = 'Average mAP';
  const meanIoU = 'mIoU@1';
  const recall50 = 'R@1 at tIoU 0.50';
  const map50 = 'mAP at tIoU 0.50';
  const overall = [
    [recognition, ['Accuracy']],
    [temporal, ['Accuracy']],
    [grounding, [f1, 'R@1 at tIoU 0.20', recall50, 'R@1 at tIoU 0.70', averageRecall, meanIoU]],
    [detection, [f1, 'mAP at tIoU 0.20', map50, 'mAP at tIoU 0.70', averagePrecision]],
    [description, descriptionMetrics],
    ['Output Format', ['Invalid output rate']],
  ];
  const subtasks = [
    ['VLMR · Video-level recognition', ['Accuracy']],
    ['CGMR · Category-constrained recognition', ['Accuracy']],
    ['ORTR · Temporal order reasoning', ['Accuracy']],
    ['OATR · Overlap-aware reasoning', ['Accuracy']],
    ['FVMG · Full-video grounding', [f1, averageRecall, meanIoU]],
    ['TCMG · Time-constrained grounding', [f1, averageRecall, meanIoU]],
    ['COMG · Co-occurrence grounding', [f1, averageRecall, meanIoU]],
    ['FVMD · Full-video detection', [f1, averagePrecision]],
    ['COMD · Constrained detection', [f1, averagePrecision]],
    ['FVDS · Full-video description', descriptionMetrics],
    ['TCDS · Time-constrained description', descriptionMetrics],
    ['CCDS · Category-constrained description', descriptionMetrics],
  ];
  const paired = [
    [recognition, ['Accuracy']],
    [temporal, ['Accuracy']],
    [grounding, [f1, recall50, averageRecall, meanIoU]],
    [detection, [f1, map50, averagePrecision]],
  ];
  const views = {
    overall: { groups: overall, initial: 1, table: 2, page: 8, style: 'score' },
    subtasks: { groups: subtasks, initial: 6, table: 16, page: 36, style: 'score' },
    labelFree: { groups: paired, initial: 0, table: 10, page: 30, style: 'delta' },
    fineTuning: { table: 17, page: 38, style: 'paired' },
  };
  const allMetrics = overall.flatMap(([group, names]) => names.map(name => ({ group, name })));
  const highlights = [0, 1, 6, 12, 13];
  const shortListSize = 8;
  const metric = document.getElementById('benchmark-metric');
  const metricLabel = document.getElementById('benchmark-metric-label');
  const model = document.getElementById('benchmark-model');
  const modelField = document.getElementById('benchmark-model-field');
  const chartTitle = document.getElementById('benchmark-chart-title');
  const chartNote = document.getElementById('benchmark-chart-note');
  const source = document.getElementById('benchmark-source');
  const paperFile = source.getAttribute('href').split('#')[0];
  const chart = document.getElementById('benchmark-chart');
  const axis = document.getElementById('benchmark-axis');
  const legend = document.getElementById('benchmark-legend');
  const more = document.getElementById('benchmark-more');
  const tableCaption = document.getElementById('benchmark-table-caption');
  const tableHead = document.getElementById('benchmark-table-head');
  const tableBody = document.getElementById('benchmark-table-body');
  const viewButtons = [...explorer.querySelectorAll('[data-benchmark-view]')];
  const activeOptions = {};
  let activeView = 'overall';
  let showAll = false;

  function element(tag, className, content) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (content !== undefined) item.textContent = content;
    return item;
  }

  function populateMetrics() {
    if (activeView === 'fineTuning') {
      const choices = ['Highlights Across Five Tasks', ...overall.map(([group]) => group), 'All Metrics'];
      metric.replaceChildren(...choices.map((label, index) => new Option(label, index)));
      metric.value = activeOptions[activeView] ?? 0;
      return;
    }

    const { groups, initial } = views[activeView];
    let index = 0;
    const options = groups.map(([group, names]) => {
      const groupElement = element('optgroup');
      groupElement.label = group;
      groupElement.append(...names.map(name => new Option(name, index++)));
      return groupElement;
    });
    metric.replaceChildren(...options);
    metric.value = activeOptions[activeView] ?? initial;
  }

  function getChart() {
    if (activeView === 'fineTuning') {
      const [name, base, tuned, delta] = mmaMtuResults.fineTuning[Number(model.value)];
      const selection = Number(metric.value);
      const rows = allMetrics.map(({ group, name: metricName }, index) => ({
        name: `${group} · ${metricName}`,
        group,
        index,
        values: [base[index], tuned[index], delta[index]],
      })).filter(row => selection === 0 ? highlights.includes(row.index) :
        selection > overall.length || row.group === overall[selection - 1][0]);
      return {
        title: `${name} Before and After Fine-Tuning`,
        headers: ['Metric', 'Base', 'Fine-Tuned', 'Difference'],
        note: 'Same model evaluated before and after supervised fine-tuning on MMA-MTU. Lower is better for invalid output rate.',
        rows,
      };
    }

    const index = Number(metric.value);
    const option = metric.selectedOptions[0];
    const title = `${option.parentElement.label} · ${option.textContent}`;
    if (activeView === 'labelFree') {
      const rows = mmaMtuResults.labelFree.map(([name, values]) => ({ name, values: values[index] }));
      rows.sort((a, b) => Math.abs(b.values[2]) - Math.abs(a.values[2]));
      return {
        title,
        headers: ['Model', 'Label', 'Label-Free', 'Difference'],
        note: 'Label-free minus label score on matched queries, in points. Largest changes appear first.',
        rows,
      };
    }

    const lowerIsBetter = activeView === 'overall' && index === allMetrics.length - 1;
    const direction = lowerIsBetter ? -1 : 1;
    const rows = mmaMtuResults[activeView].map(([name, values]) => ({ name, values: [values[index]] }));
    rows.sort((a, b) => direction * (b.values[0] - a.values[0]));
    return {
      title,
      headers: ['Model', 'Score'],
      note: `Zero-shot test-set scores. ${lowerIsBetter ? 'Lower' : 'Higher'} is better.`,
      rows,
    };
  }

  function formatScore(value, signed = false) {
    return `${signed && value > 0 ? '+' : ''}${value.toFixed(2)}`;
  }

  function getScale(rows, style) {
    const maximum = Math.max(...rows.flatMap(({ values }) => {
      if (style === 'delta') return Math.abs(values[2]);
      return style === 'paired' ? values.slice(0, 2) : values[0];
    }));
    if (maximum === 0) return 1;
    const magnitude = 10 ** Math.floor(Math.log10(maximum));
    return [1, 2, 5, 10].find(step => step * magnitude >= maximum) * magnitude;
  }

  function renderBar(score, scale, style, series, label) {
    const delta = style === 'delta';
    const size = Math.abs(score) / scale * (delta ? 50 : 100);
    const start = delta ? 50 - (score < 0 ? size : 0) : 0;
    const track = element('span', 'benchmark-track');
    track.setAttribute('aria-hidden', 'true');
    const fill = element('span', `benchmark-fill ${series}`);
    fill.style.insetInlineStart = `${start}%`;
    fill.style.width = `${size}%`;
    track.append(fill);

    const value = element('span', 'benchmark-value', formatScore(score, delta));
    if (label) value.prepend(element('span', 'is-sr-only', `${label} `));
    const bar = element('div', 'benchmark-bar');
    bar.append(track, value);
    return bar;
  }

  function renderPlot(rows, style, scale) {
    chart.dataset.style = style;
    const axisValues = style === 'delta' ? [-scale, -scale / 2, 0, scale / 2, scale] :
      [0, scale / 4, scale / 2, scale * 0.75, scale];
    axis.replaceChildren(...axisValues.map(value => element('span', '', String(Number(value.toFixed(2))))));
    legend.hidden = style !== 'paired';
    legend.replaceChildren(element('span', 'benchmark-key-base', 'Base'), element('span', 'benchmark-key-tuned', 'Fine-tuned'));

    chart.replaceChildren(...rows.map(({ name, values }) => {
      const row = element('li', 'benchmark-row');
      const bars = element('div', 'benchmark-bars');
      if (style === 'paired') {
        bars.append(renderBar(values[0], scale, style, 'benchmark-fill-base', 'Base'),
          renderBar(values[1], scale, style, '', 'Fine-tuned'));
      } else {
        const score = style === 'delta' ? values[2] : values[0];
        bars.append(renderBar(score, scale, style, score < 0 ? 'benchmark-fill-negative' : ''));
      }
      row.append(element('span', 'benchmark-row-name', name), bars);
      return row;
    }));
  }

  function renderTable(headers, rows) {
    const headings = element('tr');
    headings.append(...headers.map(label => {
      const cell = element('th', '', label);
      cell.scope = 'col';
      return cell;
    }));
    tableHead.replaceChildren(headings);
    tableBody.replaceChildren(...rows.map(({ name, values }) => {
      const row = element('tr');
      const header = element('th', '', name);
      header.scope = 'row';
      row.append(header, ...values.map((value, index) => element('td', '', formatScore(value, index === 2))));
      return row;
    }));
  }

  function render() {
    const { title, note, headers, rows } = getChart();
    const { table, page, style } = views[activeView];
    const visible = showAll ? rows : rows.slice(0, shortListSize);
    source.textContent = `Table ${table} in the paper`;
    source.href = `${paperFile}#page=${page}`;
    chartTitle.textContent = title;
    chartNote.textContent = `${note} Showing ${visible.length} of ${rows.length}.`;
    tableCaption.textContent = title;
    renderPlot(visible, style, getScale(rows, style));
    renderTable(headers, rows);
    more.hidden = rows.length <= shortListSize;
    more.textContent = showAll ? `Show first ${shortListSize}` : `Show all ${rows.length}`;
    more.setAttribute('aria-expanded', String(showAll));
  }

  viewButtons.forEach(button => button.addEventListener('click', () => {
    if (activeView === button.dataset.benchmarkView) return;
    activeView = button.dataset.benchmarkView;
    showAll = false;
    viewButtons.forEach(view => view.setAttribute('aria-pressed', String(view === button)));
    modelField.hidden = activeView !== 'fineTuning';
    metricLabel.textContent = activeView === 'fineTuning' ? 'Metrics' : 'Metric';
    populateMetrics();
    render();
  }));

  metric.addEventListener('change', () => {
    activeOptions[activeView] = metric.value;
    showAll = false;
    render();
  });
  model.addEventListener('change', render);
  more.addEventListener('click', () => {
    showAll = !showAll;
    render();
  });

  model.replaceChildren(...mmaMtuResults.fineTuning.map(([name], index) => new Option(name, index)));
  populateMetrics();
  render();
  explorer.hidden = false;
})();
