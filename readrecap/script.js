/**
 * Readrecap Application Logic
 * Handles file parsing, NLP simulation (extractive summarization),
 * interactive navigation, and Text-to-Speech.
 */
class ReadRecapApp {
    constructor() {
        this.state = {
            fullText: "",
            sentences: [], // Array of {text, id, elementRef}
            summaryPoints: [],
            isPlaying: false,
            currentIndex: 0,
            utterance: null,
            voices: [],
            rate: 1,
            lang: 'en-US'
        };
        
        this.init();
    }

    init() {
        // Bind UI Elements
        this.bindEvents();

        // Initialize Drag & Drop
        const dropZone = document.getElementById('drop-zone');
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.style.borderColor = 'var(--secondary)';
        });
        dropZone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            dropZone.style.borderColor = 'var(--primary)';
        });
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.style.borderColor = 'var(--primary)';
            const files = e.dataTransfer.files;
            if (files.length) this.processFile(files[0]);
        });

        // Load voices
        window.speechSynthesis.onvoiceschanged = () => {
            this.state.voices = window.speechSynthesis.getVoices();
        };
    }

    bindEvents() {
        // Upload buttons
        const uploadInput = document.getElementById('file-upload');
        const uploadTriggerBtn = document.getElementById('btn-upload-trigger');
        const browseBtn = document.getElementById('btn-browse');

        if (uploadTriggerBtn) {
            uploadTriggerBtn.addEventListener('click', () => uploadInput.click());
        }
        if (browseBtn) {
            browseBtn.addEventListener('click', () => uploadInput.click());
        }
        
        uploadInput.addEventListener('change', (e) => this.handleFileSelect(e.target));

        // Header buttons
        document.getElementById('btn-load-sample').addEventListener('click', () => this.loadSample());
        document.getElementById('btn-demo').addEventListener('click', () => this.loadSample());

        // Controls
        document.getElementById('summary-length').addEventListener('change', () => this.regenerateSummary());
        document.getElementById('btn-regenerate').addEventListener('click', () => this.regenerateSummary());

        // Audio
        document.getElementById('play-btn').addEventListener('click', () => this.toggleAudio());
        document.getElementById('voice-settings-toggle').addEventListener('click', () => this.toggleVoiceSettings());
        document.getElementById('rate-range').addEventListener('input', (e) => this.setRate(e.target.value));
    }

    // --- File Handling ---

    handleFileSelect(input) {
        if (input.files && input.files[0]) {
            this.processFile(input.files[0]);
        }
    }

    loadSample() {
        const sampleText = `
            The Future of Artificial Intelligence in Healthcare.
            
            Artificial Intelligence (AI) is rapidly transforming the healthcare landscape, offering unprecedented opportunities for improving patient outcomes and streamlining operations. From diagnostic imaging to personalized treatment plans, AI algorithms are becoming essential tools for medical professionals worldwide.
            
            One of the most significant applications of AI is in medical imaging. Deep learning models can now analyze X-rays, MRIs, and CT scans with accuracy that often rivals or exceeds human radiologists. This technology enables earlier detection of diseases such as cancer, potentially saving millions of lives through timely intervention.
            
            Beyond diagnostics, AI is revolutionizing drug discovery. Traditionally a decade-long process, pharmaceutical development is being accelerated by AI's ability to predict molecular behavior and identify promising drug candidates. This reduces costs and brings life-saving medications to market much faster.
            
            However, the integration of AI into healthcare is not without challenges. Data privacy remains a paramount concern, as patient records are highly sensitive. Ensuring that AI systems are transparent and free from bias is also critical to maintaining trust and equity in medical care.
            
            Looking ahead, the convergence of AI with robotics promises to make surgery more precise and less invasive. Surgeons are already assisted by robotic arms controlled by AI-enhanced interfaces, leading to smaller incisions and faster recovery times for patients.
            
            In conclusion, while hurdles remain, the potential for AI to enhance human health is immense. By combining computational power with human compassion, the future of healthcare looks brighter than ever.
        `;
        
        this.showLoader("Loading Sample Document", "Initializing NLP Models...");
        setTimeout(() => {
            this.parseTextContent(sampleText, "The Future of AI in Healthcare");
            this.hideLoader();
            this.showToast('Sample document loaded successfully', 'success');
        }, 1500);
    }    
    
    async extractTextFromPDF(file) {
        // Set the worker source to ensure PDF.js works correctly
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

        const buffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
        let text = "";

        for (let i = 1; i <= pdf.numPages; i++) {
            try {
                const page = await pdf.getPage(i);
                const content = await page.getTextContent();
                // Join strings and add page breaks for structure
                text += content.items.map(item => item.str).join(" ") + "\n\n";
            } catch (err) {
                console.error(`Error reading page ${i}:`, err);
            }
        }
        return text;
    }

    // Clean book front-matter so summaries look like demo
    cleanBookText(text) {
        return text
            .replace(/COPYRIGHT|ISBN|PUBLISHER|TRANSLATED BY|ALL RIGHTS RESERVED/gi, "")
            .replace(/^[A-Z\s]{10,}$/gm, "")   // remove ALL CAPS junk
            .replace(/\s{2,}/g, " ")
            .trim();
    }

    async processFile(file) {
        this.showLoader("Uploading & Parsing", "Extracting readable text...");

        let rawText = "";
        if (file.type === "application/pdf") {
            rawText = await this.extractTextFromPDF(file);
        } else {
            rawText = await file.text();
        }

        const cleanText = this.cleanBookText(rawText);

        setTimeout(() => {
            this.parseTextContent(cleanText, file.name);
            this.hideLoader();
            this.showToast("Document processed successfully", "success");
        }, 800);
    }


    // --- Core NLP Simulation ---

    parseTextContent(text, title) {
        this.state.fullText = text;
        document.getElementById('doc-title').textContent = title;
        
        // Simple tokenization
        const rawSentences = text.match(/[^\.!\?]+[\.!\?]+/g) || [text];
        
        // Calculate reading time (avg 200 wpm)
        const wordCount = text.trim().split(/\s+/).length;
        document.getElementById('word-count').textContent = wordCount;
        const minutes = Math.ceil(wordCount / 200);
        document.getElementById('reading-time').textContent = `Reading time: ${minutes} min`;

        // Build DOM structure for document viewer
        const docBody = document.getElementById('doc-body');
        docBody.innerHTML = ''; // Clear previous

        this.state.sentences = rawSentences.map((s, index) => {
            const div = document.createElement('div');
            div.className = 'doc-section';
            div.id = `doc-sec-${index}`;
            div.textContent = s.trim();
            div.style.marginBottom = "12px";
            docBody.appendChild(div);
            return {
                text: s.trim(),
                id: `doc-sec-${index}`,
                element: div
            };
        });

        this.regenerateSummary();
    }

    regenerateSummary() {
        const lengthSetting = document.getElementById('summary-length').value;
        const summaryOutput = document.getElementById('summary-output');
        summaryOutput.innerHTML = '<div style="text-align:center; padding:2rem;">Generating summary...</div>';

        // Simulate AI processing delay
        setTimeout(() => {
            this.state.summaryPoints = this.runExtractiveSummarization(lengthSetting);
            this.renderSummary();
            this.stopAudio(); // Reset audio on new summary
        }, 600);
    }

    /**
     * Simulates BART/T5 Abstractive/Extractive capabilities.
     * Algorithm: Picks sentences based on length and position (simplified extractive).
     */
    runExtractiveSummarization(length) {
        const total = this.state.sentences.length;
        let count = 0;

        if (length === 'short') count = Math.max(1, Math.floor(total * 0.2));
        else if (length === 'medium') count = Math.max(2, Math.floor(total * 0.4));
        else count = Math.max(3, Math.floor(total * 0.6));

        // Pick sentences distributed throughout the text (Intro, Middle, End)
        const selected = [];
        const step = Math.floor(total / count);
        
        for (let i = 0; i < count; i++) {
            let idx = (i * step);
            if (idx >= total) idx = total - 1;
            selected.push(this.state.sentences[idx]);
        }

        return selected;
    }

    // --- UI Rendering ---

    renderSummary() {
        const container = document.getElementById('summary-output');
        container.innerHTML = '';

        this.state.summaryPoints.forEach((point, index) => {
            const el = document.createElement('div');
            el.className = 'summary-point';
            el.id = `sum-point-${index}`;
            el.innerHTML = `
                <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">
                    Point ${index + 1}
                </div>
                <div>${point.text}</div>
            `;
            
            // Interactive Navigation
            el.addEventListener('click', () => {
                this.navigateToSection(point.id, index);
            });

            container.appendChild(el);
        });
    }

    navigateToSection(docId, sumIndex) {
        // Scroll Document
        const docEl = document.getElementById(docId);
        if (docEl) {
            docEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            
            // Flash effect
            docEl.classList.add('highlighted');
            setTimeout(() => docEl.classList.remove('highlighted'), 2000);
        }

        // Highlight Summary Item
        document.querySelectorAll('.summary-point').forEach(p => p.classList.remove('active-highlight'));
        const sumEl = document.getElementById(`sum-point-${sumIndex}`);
        if (sumEl) sumEl.classList.add('active-highlight');
    }

    // --- Audio / TTS ---

    toggleVoiceSettings() {
        const el = document.getElementById('voice-settings');
        el.style.display = el.style.display === 'none' ? 'block' : 'none';
    }

    setRate(val) {
        this.state.rate = parseFloat(val);
        // If playing, we might need to restart to apply rate, but usually it updates on next sentence
    }

    toggleAudio() {
        if (this.state.isPlaying) {
            this.stopAudio();
        } else {
            this.playAudio();
        }
    }

    playAudio() {
        if (this.state.summaryPoints.length === 0) return;

        this.state.isPlaying = true;
        this.updatePlayButton();
        
        // Determine start index
        if (this.state.currentIndex >= this.state.summaryPoints.length) {
            this.state.currentIndex = 0;
        }

        this.speakSentence(this.state.currentIndex);
    }

    stopAudio() {
        this.state.isPlaying = false;
        window.speechSynthesis.cancel();
        this.updatePlayButton();
        
        // Remove playing highlights
        document.querySelectorAll('.summary-point').forEach(p => p.classList.remove('playing'));
        document.getElementById('audio-progress').style.width = '0%';
    }

    speakSentence(index) {
        if (!this.state.isPlaying || index >= this.state.summaryPoints.length) {
            this.stopAudio();
            return;
        }

        const point = this.state.summaryPoints[index];
        
        // UI Updates
        this.highlightSummaryItem(index);
        this.navigateToSection(point.id, index); // Sync scroll with audio
        
        // Progress Bar
        const progress = ((index + 1) / this.state.summaryPoints.length) * 100;
        document.getElementById('audio-progress').style.width = `${progress}%`;

        // Speech
        const utterance = new SpeechSynthesisUtterance(point.text);
        utterance.rate = this.state.rate;
        
        // Attempt to match language
        const langCode = document.getElementById('summary-lang').value;
        utterance.lang = langCode;

        // Select voice (optional refinement: try to find a specific matching voice)
        // const voice = this.state.voices.find(v => v.lang.includes(langCode));
        // if (voice) utterance.voice = voice;

        utterance.onend = () => {
            this.state.currentIndex++;
            this.speakSentence(this.state.currentIndex);
        };

        utterance.onerror = () => {
            console.warn("Audio error, skipping to next");
            this.state.currentIndex++;
            this.speakSentence(this.state.currentIndex);
        };

        window.speechSynthesis.speak(utterance);
    }

    highlightSummaryItem(index) {
        document.querySelectorAll('.summary-point').forEach(p => p.classList.remove('playing'));
        const el = document.getElementById(`sum-point-${index}`);
        if (el) el.classList.add('playing');
    }

    updatePlayButton() {
        const btn = document.getElementById('play-btn');
        if (this.state.isPlaying) {
            btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
            btn.classList.replace('btn-primary', 'btn-secondary');
        } else {
            btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
            btn.classList.replace('btn-secondary', 'btn-primary');
        }
    }

    // --- Utilities ---

    showLoader(title, subtitle) {
        const l = document.getElementById('loader');
        document.getElementById('loader-text').textContent = title;
        document.getElementById('loader-subtext').textContent = subtitle;
        l.style.display = 'flex';
    }

    hideLoader() {
        document.getElementById('loader').style.display = 'none';
        document.getElementById('upload-overlay').style.opacity = '0';
        setTimeout(() => {
            document.getElementById('upload-overlay').style.display = 'none';
            document.getElementById('workspace').style.opacity = '1';
        }, 300);
    }

    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
}

// Initialize App
const app = new ReadRecapApp();