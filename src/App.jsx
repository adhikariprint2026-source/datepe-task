import { useState } from 'react'
import './App.css'
const WEIGHTS = {
  face: 0.25,
  lighting: 0.20,
  expression: 0.20,
  framing: 0.15,
  background: 0.10,
  authenticity: 0.10,
};

function calculateScore(factors) {
  if (!factors) return 0;
  let total = 0;
  for (let key in WEIGHTS) {
    total += (factors[key] || 0) * WEIGHTS[key];
  }
  if (factors.safety === "fail") {
    total = Math.min(total, 3);
  }
  return Math.round(total * 10) / 10;
}

async function analyzePhoto(preview) {
  const base64 = await new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, 1024 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * scale)
      c.height = Math.round(img.height * scale)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      res(c.toDataURL('image/jpeg', 0.82).split(',')[1])
    }
    img.onerror = rej
    img.src = preview
  })

  const prompt = `You are DatePe photo coach. Analyze ONLY photo quality for a dating profile, never rate looks, beauty, skin, age, gender or identity. Do not identify person.
First check safety: if person looks under 18, or no clear human face, or group photo where main person unclear, or sunglasses/face covered, or unsafe content, set safetyFlag true and safety fail.
Give each factor score 0 to 10 for photo quality only: face clarity and visibility, lighting and sharpness, expression and eye contact, framing and pose, background, authenticity (real and recent look).
Be kind, specific, Indian context friendly.
Reply ONLY valid JSON, no markdown:
{"verdict":"Good","safetyFlag":false,"factors":{"face":8,"lighting":7,"expression":8,"framing":7,"background":6,"authenticity":9,"safety":"pass"},"summary":"one line why this photo works or not","good":["point1","point2"],"fix":["point1","point2"],"caption":"one caption idea"}`;

  const resp = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, base64, mimeType: 'image/jpeg' })
  });
  const data = await resp.json()
  if (!resp.ok) throw new Error(data.error?.message || 'AI failed')
  const raw = data.candidates[0].content.parts[0].text;
const text = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
const parsed = JSON.parse(text);
  parsed.score = calculateScore(parsed.factors);
  if (parsed.safetyFlag) parsed.verdict = "Not suitable";
  else if (parsed.score >= 7) parsed.verdict = "Good";
  else if (parsed.score >= 5) parsed.verdict = "Average";
  else parsed.verdict = "Not suitable";
  return parsed;
}

function ResultCard({ result }) {
  return (
    <div className="result">
      <div className="score">{result.score}/10</div>
      <h3>{result.verdict} {result.safetyFlag ? '⚠️' : ''}</h3>
      <p>{result.summary}</p>
      {result.factors && (
        <div className="factors">
          <h4>Score breakdown</h4>
          {Object.entries(WEIGHTS).map(([k, w]) => (
            <div key={k} className="factor">
              <span>{k} ({Math.round(w * 100)}%)</span>
              <div className="bar">
                <div style={{ width: `${(result.factors[k] || 0) * 10}%` }}></div>
              </div>
              <b>{result.factors[k]}/10</b>
            </div>
          ))}
        </div>
      )}
      <h4>✅ Strengths</h4>
      {result.good?.map((x,i)=><p key={i}>• {x}</p>)}
      <h4>🔧 Fix this</h4>
      {result.fix?.map((x,i)=><p key={i}>• {x}</p>)}
      <h4>💬 Caption idea</h4>
      <p className="caption">"{result.caption}"</p>
    </div>
  )
}

function App() {
  const [mode, setMode] = useState('single')
  const [image, setImage] = useState(null)
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)
  const [photos, setPhotos] = useState([])
  const [ranked, setRanked] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function handlePhoto(e) {
    const file = e.target.files[0]
    if (!file) return
    setImage(file)
    setPreview(URL.createObjectURL(file))
    setResult(null)
    setError('')
  }

  function handleThree(e) {
    const files = Array.from(e.target.files).slice(0, 3)
    setPhotos(files.map((file, i) => ({
      file,
      name: `Photo ${i + 1}`,
      preview: URL.createObjectURL(file)
    })))
    setRanked([])
    setError('')
  }

  async function analyze() {
    setLoading(true); setError(''); setResult(null)
    try {
      setResult(await analyzePhoto(preview))
    } catch (e) {
      setError(e.message)
    }
    setLoading(false)
  }

  async function analyzeThree() {
    setLoading(true); setError(''); setRanked([])
    try {
      const results = []
      for (let photo of photos) {
        const r = await analyzePhoto(photo.preview)
        results.push({ ...photo, result: r })
      }
      results.sort((a, b) => b.result.score - a.result.score)
      setRanked(results)
    } catch (e) {
      setError(e.message)
    }
    setLoading(false)
  }

  return (
    <div className="page">
      <header><h1>DatePe ❤️</h1><p>Profile Photo Analyzer</p></header>
      <div className="card">
        <div style={{display:'flex', gap:'10px', justifyContent:'center', marginBottom:'16px'}}>
          <button className="btn" style={{opacity: mode==='single' ? 1 : 0.5}} onClick={() => setMode('single')}>1 Photo</button>
          <button className="btn" style={{opacity: mode==='compare' ? 1 : 0.5}} onClick={() => setMode('compare')}>Compare 3 Photos</button>
        </div>

        {mode === 'single' && (
          <>
            <h2>Is your photo good for dating?</h2>
            <p className="sub">Upload 1 clear photo. We check face, light, smile, background and give rating out of 10.</p>
            <label className="upload">
              {preview ? <img src={preview} alt="preview" /> : <span>📸<br/>Click to upload photo</span>}
              <input type="file" accept="image/*" onChange={handlePhoto} hidden />
            </label>
            {image && <p className="file">{image.name}</p>}
            <button className="btn" disabled={!image || loading} onClick={analyze}>
              {loading ? 'Analyzing... wait 10 sec' : 'Analyze My Photo'}
            </button>
            {result && <ResultCard result={result} />}
          </>
        )}

        {mode === 'compare' && (
          <>
            <h2>Which photo should be first?</h2>
            <p className="sub">Upload 3 photos of the same person. We rate each photo and order them most likeable first.</p>
            <label className="upload">
              <span>📸📸📸<br/>Click to upload 3 photos</span>
              <input type="file" accept="image/*" multiple onChange={handleThree} hidden />
            </label>
            {photos.length > 0 && (
              <div style={{display:'flex', gap:'10px', justifyContent:'center', margin:'14px 0'}}>
                {photos.map((p, i) => (
                  <div key={i} style={{textAlign:'center'}}>
                    <img src={p.preview} alt={p.name} style={{width:'90px', height:'110px', objectFit:'cover', borderRadius:'12px'}} />
                    <p>{p.name}</p>
                  </div>
                ))}
              </div>
            )}
            {photos.length > 0 && photos.length !== 3 && <p className="error">Please select exactly 3 photos. You selected {photos.length}.</p>}
            <button className="btn" disabled={photos.length !== 3 || loading} onClick={analyzeThree}>
              {loading ? 'Analyzing 3 photos... wait 30 sec' : 'Rank My 3 Photos'}
            </button>
            {ranked.map((item, i) => (
              <div key={i} style={{marginTop:'24px', borderTop:'1px solid #eee', paddingTop:'16px'}}>
                <h3>#{i + 1} {i === 0 ? '🏆 Most likeable, use this first' : ''} - {item.name}</h3>
                <img src={item.preview} alt={item.name} style={{width:'160px', height:'200px', objectFit:'cover', borderRadius:'14px'}} />
                <p><b>Why this rank:</b> {item.result.summary}</p>
                <ResultCard result={item.result} />
              </div>
            ))}
          </>
        )}

        <p className="note">We rate photo quality only, never your looks.</p>
        {error && <p className="error">Error: {error}</p>}
      </div>
    </div>
  )
}
export default App