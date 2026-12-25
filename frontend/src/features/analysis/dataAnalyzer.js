function roundMetric(num) {
  if (!Number.isFinite(num)) return 0
  return Math.round(num * 10000) / 10000
}

export function parseDelimitedText(rawText, delimiter = ',') {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  const text = String(rawText || '').replace(/^\uFEFF/, '')

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field.trim())
      field = ''
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim())
      if (row.some((cell) => cell !== '')) rows.push(row)
      row = []
      field = ''
      i += 1
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim())
      if (row.some((cell) => cell !== '')) rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  row.push(field.trim())
  if (row.some((cell) => cell !== '')) rows.push(row)
  if (rows.length < 2) return { headers: [], records: [] }

  const headers = rows[0].map((h, idx) => h || `column_${idx + 1}`)
  const records = rows.slice(1).map((cells) => {
    const obj = {}
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = cells[c] ?? ''
    }
    return obj
  })

  return { headers, records }
}

function parseNumericValue(val) {
  if (val === null || val === undefined || val === '') return null
  if (typeof val === 'number') return Number.isFinite(val) ? val : null
  const cleaned = String(val).replace(/[$,%\s,]/g, '')
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

function computeMedian(sorted) {
  const n = sorted.length
  if (n === 0) return 0
  const mid = Math.floor(n / 2)
  return n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function analyzeRecords(records, { fileName = 'dataset', headers = null } = {}) {
  const safeRecords = Array.isArray(records) ? records : []
  if (safeRecords.length === 0) {
    return {
      fileName,
      rowCount: 0,
      columns: [],
      numericStats: {},
      categoricalStats: {},
      groupBySums: {},
      sampleRows: [],
    }
  }

  const colNames =
    Array.isArray(headers) && headers.length > 0
      ? headers
      : Array.from(
          safeRecords.reduce((set, rec) => {
            if (rec && typeof rec === 'object') {
              for (const k of Object.keys(rec)) set.add(k)
            }
            return set
          }, new Set()),
        )

  const columns = []
  const numericStats = {}
  const categoricalStats = {}
  const numericCols = []
  const categoricalCols = []

  for (const col of colNames) {
    let missingCount = 0
    const numericValues = []
    const valueCounts = new Map()
    let nonMissing = 0

    for (const rec of safeRecords) {
      const raw = rec?.[col]
      if (raw === null || raw === undefined || String(raw).trim() === '') {
        missingCount += 1
        continue
      }
      nonMissing += 1
      const num = parseNumericValue(raw)
      if (num !== null) numericValues.push(num)
      const label = String(raw).trim().slice(0, 60)
      valueCounts.set(label, (valueCounts.get(label) || 0) + 1)
    }

    const isNumeric = nonMissing > 0 && numericValues.length / nonMissing >= 0.8
    columns.push({
      name: col,
      type: isNumeric ? 'numeric' : 'categorical',
      missingCount,
    })

    if (isNumeric && numericValues.length > 0) {
      numericCols.push(col)
      const sorted = [...numericValues].sort((a, b) => a - b)
      const sum = sorted.reduce((acc, v) => acc + v, 0)
      numericStats[col] = {
        count: sorted.length,
        sum: roundMetric(sum),
        mean: roundMetric(sum / sorted.length),
        min: roundMetric(sorted[0]),
        max: roundMetric(sorted[sorted.length - 1]),
        median: roundMetric(computeMedian(sorted)),
      }
    } else if (nonMissing > 0) {
      categoricalCols.push(col)
      const topValues = Array.from(valueCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([value, count]) => ({ value, count }))
      categoricalStats[col] = {
        uniqueCount: valueCounts.size,
        topValues,
      }
    }
  }

  // Group-by sums for top 2 categorical columns against the first numeric column
  const groupBySums = {}
  const primaryNum = numericCols[0]
  if (primaryNum) {
    for (const cat of categoricalCols.slice(0, 2)) {
      const totals = new Map()
      for (const rec of safeRecords) {
        const key = String(rec?.[cat] ?? '').trim() || '(missing)'
        const val = parseNumericValue(rec?.[primaryNum])
        if (val === null) continue
        totals.set(key, (totals.get(key) || 0) + val)
      }
      groupBySums[`${cat} -> sum(${primaryNum})`] = Array.from(totals.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([group, sum]) => ({ group, sum: roundMetric(sum) }))
    }
  }

  return {
    fileName,
    rowCount: safeRecords.length,
    columns,
    numericStats,
    categoricalStats,
    groupBySums,
    sampleRows: safeRecords.slice(0, 5),
  }
}

export function analyzeDataFile(rawText, fileName = 'dataset.csv') {
  const lower = String(fileName || '').toLowerCase()
  try {
    if (lower.endsWith('.json')) {
      const parsed = JSON.parse(String(rawText || '[]'))
      const records = Array.isArray(parsed)
        ? parsed.filter((item) => item && typeof item === 'object')
        : parsed && typeof parsed === 'object'
          ? Array.isArray(parsed.data)
            ? parsed.data
            : [parsed]
          : []
      return analyzeRecords(records, { fileName })
    }
    const delimiter = lower.endsWith('.tsv') ? '\t' : ','
    const { headers, records } = parseDelimitedText(rawText, delimiter)
    return analyzeRecords(records, { fileName, headers })
  } catch {
    return null
  }
}
