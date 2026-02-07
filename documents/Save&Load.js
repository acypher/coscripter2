// Script to save text to a local file
function saveTextToFile(fileName, textContent) {
    const blob = new Blob([textContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);

    a.click();

    // Clean up
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// Example usage in your extension
// Call this function with a filename and text content to save
document.getElementById('saveButton').addEventListener('click', () => {
    const textContent = document.getElementById('textInput').value;
    saveTextToFile('savedText.txt', textContent);
});


// Script to load a saved file
function loadTextFromFile(callback) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'text/plain';

    input.addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();

            reader.onload = (e) => {
                const textContent = e.target.result;
                callback(textContent);
            };

            reader.readAsText(file);
        }
    });

    input.click();
}

/* Call this function to open a file dialog and process the file
// with the provided callback
// Example usage in your extension
document.getElementById('loadButton').addEventListener('click', () => {
    loadTextFromFile((loadedText) => {
        document.getElementById('textInput').value = loadedText;
    });
});
*/
