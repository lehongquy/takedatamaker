const startBtn = document.getElementById('startBtn');
const picrewUrlInput = document.getElementById('picrewUrl');
const progressSection = document.getElementById('progressSection');
const resultSection = document.getElementById('resultSection');
const errorSection = document.getElementById('errorSection');
const statusText = document.getElementById('statusText');
const percentageText = document.getElementById('percentage');
const progressBar = document.getElementById('progressBar');
const downloadCount = document.getElementById('downloadCount');
const errorMessage = document.getElementById('errorMessage');

let pollInterval;

startBtn.addEventListener('click', async () => {
    let url = picrewUrlInput.value.trim();
    if (!url) return alert('Vui lòng nhập ID hoặc URL Picrew');

    if (!url.startsWith('http') && !isNaN(url)) {
        url = `https://picrew.me/en/image_maker/${url}`;
    }

    // Dừng polling cũ nếu còn chạy
    clearInterval(pollInterval);

    // Reset UI
    startBtn.disabled = true;
    progressSection.classList.remove('hidden');
    resultSection.classList.add('hidden');
    errorSection.classList.add('hidden');
    progressBar.style.width = '0%';
    percentageText.innerText = '0%';
    downloadCount.innerText = '';
    statusText.innerText = 'Đang chuẩn bị...';

    try {
        const response = await fetch('/api/scrape', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url })
        });

        // ✅ Kiểm tra HTTP status trước khi parse JSON
        if (!response.ok) {
            const text = await response.text();
            throw new Error(`Server lỗi ${response.status}: ${text}`);
        }

        const data = await response.json();
        if (data.error) throw new Error(data.error);
        if (!data.sessionId) throw new Error('Server không trả về sessionId');

        startPolling(data.sessionId);

    } catch (err) {
        // ✅ Phân loại lỗi rõ ràng
        if (err.message.includes('Failed to fetch') || err.message.includes('ERR_FAILED')) {
            showError('Không thể kết nối server. Kiểm tra:\n1. Server backend đã chạy chưa?\n2. CORS đã được bật chưa?');
        } else {
            showError(err.message);
        }
    }
});

function startPolling(sessionId) {
    let failCount = 0;
    const MAX_FAIL = 5; // ✅ Cho phép tối đa 5 lần lỗi liên tiếp trước khi dừng

    pollInterval = setInterval(async () => {
        try {
            const res = await fetch(`/api/status/${sessionId}`);

            if (!res.ok) throw new Error(`Status ${res.status}`);

            const data = await res.json();
            failCount = 0; // reset khi thành công

            updateProgress(data);

            if (data.status === 'completed') {
                clearInterval(pollInterval);
                showResult(data.downloadUrl);
            } else if (data.status === 'error') {
                clearInterval(pollInterval);
                showError(data.message || 'Lỗi không xác định');
            }

        } catch (err) {
            failCount++;
            console.error(`Polling lỗi lần ${failCount}:`, err);
            if (failCount >= MAX_FAIL) {
                clearInterval(pollInterval);
                showError(`Mất kết nối với server sau ${MAX_FAIL} lần thử.`);
            }
        }
    }, 1000);
}

function updateProgress(data) {
    const statusMap = {
        'starting':    'Đang chuẩn bị...',
        'downloading': 'Đang tải ảnh...',
        'zipping':     'Đang đóng gói ZIP...',
        'completed':   'Hoàn tất!'
    };

    statusText.innerText = statusMap[data.status] || 'Đang xử lý...';

    if (data.status === 'downloading' && data.total > 0) {
        const percent = Math.round((data.progress / data.total) * 100);
        progressBar.style.width = `${percent}%`;
        percentageText.innerText = `${percent}%`;
        downloadCount.innerText = `${data.progress}/${data.total}`;
    } else if (data.status === 'zipping') {
        progressBar.style.width = '95%';
        percentageText.innerText = '95%';
        downloadCount.innerText = '';
    } else if (data.status === 'completed') {
        progressBar.style.width = '100%';
        percentageText.innerText = '100%';
    }
}

function showResult(downloadUrl) {
    progressSection.classList.add('hidden');
    resultSection.classList.remove('hidden');
    startBtn.disabled = false;

    // ✅ Lưu URL vào nút download trong resultSection nếu có
    const dlBtn = document.getElementById('downloadBtn');
    if (dlBtn) dlBtn.href = downloadUrl;

    // Tự động tải xuống
    setTimeout(() => {
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = 'picrew_images.zip';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }, 300);
}

function showError(msg) {
    progressSection.classList.add('hidden');
    errorSection.classList.remove('hidden');
    // ✅ Hiển thị xuống dòng đúng cách
    errorMessage.innerText = msg;
    startBtn.disabled = false;
}