///////////////////////////////////////////////////
//////////////  coscripter-local-save.js  ///////////////
///////////////////////////////////////////////// 
// This file contains routines for loading and saving local files containing Coscripts and procedures
// A Coscript object is created which contains a script (aka a Coscripter Procedure object)
// Coscripter2 (2024) will always use contextP = false
///////////////////////////////////////////////// 
//     STORE
//		storeCoscript
//     saveProcedure
//		getProcedureTextForWiki
//			saveCurrentCoscriptLocally
//
//     RETRIEVE
//		displayAllScriptTitles
//		retrieveCoscript
//
//		** WORK HERE
//			loadLocalProcedure
//			getCurrentCoscriptForCurrentProcedure
//			addStepIdsToLines
//		loadLocalCoscriptData
//
//		Local Display
//			displayLocalScriptList
//
//		UUID
//		Coscript Object
////////////////////////////////////////////////

////////////////////////////////////////////////////////////////////////////////
//     STORE
////////////////////////////////////////////////////////////////////////////////
/* var CoscriptStorage = {
	skdfuenrkvhcywsjrbgtnc:
	{
		uuid: "skdfuenrkvhcywsjrbgtnc",
		title: "american dream",
		body: "alphonse\nbaretta"
	},
	jwjeuenrkvhcywsjrdr4gg:
	{
		uuid: "jwjeuenrkvhcywsjrdr4gg",
		title: "lufthansa",
		body: "go to 'acypher.com'\nclick on 'animals'"
	}
}
	*/

// Eve Hewson
var CoscriptStorage =
	"{\"6f364f3d-cfa7-48dd-aa04-b8b3f46d85e1\":{\"body\":\"* go to \\\"https://en.wikipedia.org/wiki/Eve_Hewson\\\"\\n* control-click the second \\\"The Knick\\\" link\",\"coscriptJson\":\"{\\\"UUID\\\":\\\"6f364f3d-cfa7-48dd-aa04-b8b3f46d85e1\\\",\\\"savedP\\\":true,\\\"procedure\\\":{\\\"scriptjson\\\":{\\\"id\\\":null,\\\"coscripter-wiki-url\\\":null,\\\"coscripter-executed-url\\\":null,\\\"body\\\":\\\"* go to \\\\\\\"https://en.wikipedia.org/wiki/Eve_Hewson\\\\\\\"\\\\n* control-click the second \\\\\\\"The Knick\\\\\\\" link\\\",\\\"title\\\":\\\"(no title)\\\"},\\\"currentRowIndex\\\":-1}}\",\"title\":\"Eve Hewson\",\"uuid\":\"6f364f3d-cfa7-48dd-aa04-b8b3f46d85e1\"}}"

async function initializeCoscriptStorage() {
	// does it already exist?
	if (!retrieveCoscript("6f364f3d-cfa7-48dd-aa04-b8b3f46d85e1")) {
		browser.storage.local.set(JSON.parse(CoscriptStorage));
	}
}

/////////////////////////////////////
//		storeCoscript
// Called by saveCurrentCoscriptLocally,
//  which is called by saveProcedure
async function storeCoscript(coscript) {
	const uuid = coscript.getUUID();
	const title = coscript.getTitle();
	const body = coscript.getBody();
	const coscriptJson = JSON.stringify(coscript)

	// Store the new coscriptData object with its UUID as key
	const coscriptData = { uuid: uuid, title: title, body: body, coscriptJson: coscriptJson };
	await browser.storage.local.set({ [uuid]: coscriptData });
	console.log("Coscript added successfully:", title);
}

////////////////////////////////////////////////////////////////////////////////
//     saveProcedure
////////////////////////////////////////////////////////////////////////////////
// Returns true iff procedure was saved
function saveProcedure() {
	// TL: We should probably remove this because it does some unpredictable rewriting of the script on save
	var saveData = true;
	// this needs to be synced more permanently with the currentProcedure data but here's definitely a good point for a snapshot
	if (!currentProcedure) currentProcedure = new Procedure();
	currentProcedure.setTitle(getProcedureTitle());
	currentProcedure.setBody(getProcedureTextForWiki(saveData));

	currentCoscript.savedP = true;
	saveCurrentCoscriptLocally()

	var scriptSaved = "Script saved"
	statusDisplay.setStatus(scriptSaved);
	edited = false;
	setProcedureTitle(currentProcedure.getTitle());
	return true;
}

function warnOnSaveP() {
	/*
	var coscripterPrefs = Utils.getCoscripterPrefs();
	if (coscripterPrefs.prefHasUserValue("warnOnSaveP")) {
		return coscripterPrefs.getBoolPref("warnOnSaveP")
	} else {
		return true
	}
		*/
	return; true
}

//		getProcedureTextForWiki
function getProcedureTextForWiki(saveData) {
	// Do a simple transformation to wiki format
	var lines = procedureInteractor.getLines();

	var text = "";

	for (var i = 0; i < lines.length; i++) {
		var line = lines[i];

		if (i > 0)
			text += "\n";

		var l = "";
		if (isLineStep(line)) {
			l = getStep(line, saveData);
		} else {
			l = getComment(line);
		}

		text += l;
	}

	return text;
}

//////////////////////////////////////////////////////
//			saveCurrentCoscriptLocally
function saveCurrentCoscriptLocally() {
	if (!currentProcedure || !currentCoscript) return;
	if (!currentCoscript.getUUID()) debug("saveCurrentCoscriptLocally: currentCoscript has no UUID")
	var uuid = currentCoscript.getUUID()

	// Populate the currentCoscript object prior to saving it to file
	currentCoscript.procedure = currentProcedure
	var title = currentProcedure.scriptJson.title
	if (!title) title = "no title"

	storeCoscript(currentCoscript)

}


/////////////////////////////////////
//     RETRIEVE
///////////////////////////////////////

/////////////////////////////////////
//		displayAllScriptTitles
async function displayAllScriptTitles() {
	const allSaved = await browser.storage.local.get(null);
	const allCoscripts = Object.values(allSaved);
	let allRowInfo = []
	allCoscripts.forEach((coscript) => {
		let scriptInfo = { title: coscript.title, uuid: coscript.uuid }
		allRowInfo.push(scriptInfo)
	})

	// Create a container element
	const container = document.getElementById("scriptTitlesArea")
	container.innerHTML = '';

	// Loop through the list and create individual lines
	allRowInfo.forEach(entry => {
		const line = document.createElement('div');
		line.textContent = entry.title;
		line.style.cursor = 'pointer';

		// Add click event listener to load the coscript
		line.addEventListener('click', () => {
			loadLocalCoscript(entry.uuid, false)
		});

		// Add the line to the container
		container.appendChild(line);
	});
}

/////////////////////////////////////
//		retrieveCoscript
function retrieveCoscript(uuid) {
	browser.storage.local.get(uuid)
		.then((result) => {
			if (Object.keys(result).length == 0) return null;
			let coscriptData = Object.entries(result)[0][1];
			console.log("retrieveCoscript returns " + coscriptData.title)
			let coscript = JSON.parse(coscriptData.coscriptJson)
			return coscript;
		})
}

async function retrieveCoscriptByTitle(title) {
	// Retrieve all items in storage
	const data = await browser.storage.local.get(null);
	const foundCoscript = data.find((coscript) => coscript.title === title);

	if (foundCoscript) {
		console.log("Found Coscript: ", foundCoscript);
		return foundCoscript;
	} else {
		console.log("No Coscript found with the title: " + title);
		return null;
	}
}




function fillInStepList() {
	var stepList = currentCoscript.stepList
	var lines = procedureInteractor.getLines()
	for (var i = 0; i < lines.length; i++) {
		var line = lines[i]
		var stepId = line.getAttribute("stepId")
		if (stepId) stepList[i] = stepId
	}
}

//			deleteLocalProcedure
// Called by clicking the red X icon for a line in the Welcome page's local script list
function deleteLocalProcedure(uuid) {
	//debug("deleteLocalProcedure called with uuid " + uuid)
	var localScriptFile = getLocalScriptFile(uuid)
	if (localScriptFile.exists()) localScriptFile.remove(false);
	var dataFolder = getCoscriptDataFolder(uuid)
	if (dataFolder && dataFolder.exists()) dataFolder.remove(true);

	/*
	// If the procedure has an id (ie it has been saved on koalescence)
	//remove the entry in the idUuidPairs file
	// todo
	var pair = null
	for (pair in idUuidPairs) {
		var uuid = pair
	}
	*/

	loadWelcomePage(true)
}


// Called by clicking on the Title of a coscript 
// in the Welcome page's coscript list
// It sets up the UI, retrieves the stored coscript, and passes it to loadLocalProcedure, which calls loadLocalProcedureData
////////////////////
//			loadLocalCoscript
function loadLocalCoscript(uuid, runP) {
	initScriptMode();
	// retrieve stored coscript object
	browser.storage.local.get(uuid)
	.then((result) => {
		if (Object.keys(result).length == 0) return null;
		let coscriptData = Object.entries(result)[0][1];
		console.log("loadLocalCoscript retrieved " + coscriptData.title)
		let coscript = JSON.parse(coscriptData.coscriptJson)
		loadLocalProcedure(coscript, runP)
	})
}

////////////////////
//			loadLocalProcedure
function loadLocalProcedure(coscript, runP) {
	let scriptJson = coscript.procedure.scriptjson	// includes body & title

	currentCoscript = coscript
	currentProcedure = new Procedure(scriptJson)

	setProcedureTitle(currentProcedure.getTitle())

	/* Populate "Params" tab with script variables
	if (params !== null) setScriptVariables(params)
	else setScriptVariables(null); // Clear out script variables
	*/

	loadProcedureIntoInteractor(currentProcedure.getBody())
	loadProcedureHandlers()

	var cmds = compileScript()
	runner.loadScript(cmds, null)

	//previewCurrentLine(false)	// Immediately process first line
	let clickStepOrRun = "Click Step Or Run"
	if (!runP) statusDisplay.setStatus(clickStepOrRun)
	else onRun(true)
}

// Get the actual textual instruction steps for this Coscript's procedure
function getCoscriptFileProcedure(coscript) {
	var procedureObject = coscript.procedure
	var procedureScript = procedureObject.scriptJson
	var procedureBody = procedureScript.body
	var procedureTitle = procedureScript.title

}


//			getCurrentCoscriptForCurrentProcedure
// Creates the currentCoscript object that corresponds to the currentProcedure.
// Called by onNew() without a uuid. 
// With a uuid, it's a local script, 
// and the user clicked on its name in the sidebar's welcome page. 
// and it is called by loadProcedureData, 
// which is called 1) by loadProcedure (which passes in the uuid)
function getCurrentCoscriptForCurrentProcedure(uuid) {
	currentCoscript = new Coscript
	if (!uuid) uuid = Utils.generateUUID()	// new script
	currentCoscript.setUUID(uuid)
	loadLocalCoscriptData(uuid)
}

//		loadLocalCoscriptData
function loadLocalCoscriptData(uuid) {
	console.log("starting loadLocalCoscriptData")
	// retrieveCoscript:
	browser.storage.local.get(uuid)
		.then((result) => {
			if (Object.keys(result).length == 0) return null;
			let coscriptData = Object.entries(result)[0][1];
			console.log("retrieveCoscript returns " + coscriptData.title)
			let coscript = JSON.parse(coscriptData.coscriptJson)
			currentCoscript.body = coscript.body
			currentCoscript.title = coscript.title
		})
}

// Each line in the Editor has a stepId which stays the same 
//even if the user edits the script and its line number changes.
// Called by loadLocalProcedureData in sidebar

//			addStepIdsToLines
function addStepIdsToLines() {
	var stepList = currentCoscript.stepList
	for (var step in stepList) {
		if (isNaN(Number(step)))
			continue;
		var editorLine = procedureInteractor.getLineWithNumber(step)
		if (editorLine)
			editorLine.setAttribute("stepId", stepList[step])
	}
	// Create stepIds for any lines that don't yet have them (eg the first time a procedure is loaded)
	for (var i = 0; i < procedureInteractor.getLineCount(); i++) {
		editorLine = procedureInteractor.getLineWithNumber(i)
		var stepId = editorLine.getAttribute("stepId")
		if (!stepId)
			makeNewStepIdForEditorLine(i)
	}
}

// Called by addStepIdsToLines above, which is called by loadProcedureData in sidebar when contextP is true
// Also called by completeGeneratedCommandForPbD in context.js
function makeNewStepIdForEditorLine(lineNumber) {
	var newStepId = currentCoscript.largestStepId + 1
	currentCoscript.largestStepId = newStepId
	var editorLine = procedureInteractor.getLineWithNumber(lineNumber)
	editorLine.setAttribute("stepId", newStepId)
	return newStepId
}


//////////////////////////////////////////////////////
//		Local Display
//////////////////////////////////////////////////////

////////////////////
// Display a list of the local procedures in the Welcome Page
////////////////////
//			displayLocalScriptList
function displayLocalScriptList(welcomePage) {
	//debug("displayLocalScriptList")
	var doc = welcomePage.contentDocument
	var divForTableElement = doc.getElementById("mineDiv")
	var scriptTableElement = doc.getElementById("mylocalscripts")
	//scriptTableElement.innerHTML = null
	var newTableElement = doc.createElement('table')
	newTableElement.setAttribute('width', "100%")

	getLocalScriptTitles()
	var li = null
	for (uuid in uuidTitlePairs) {
		var title = uuidTitlePairs[uuid]
		title = title.substring(0, 40)
		//debug("uuidTitlePair is " + uuid + "|" + title)
		var row = doc.createElement("tr")
		row.innerHTML = "<td>" + title + "</td><td><img src='chrome://coscripter/skin/images/open-in-sidebar.gif' onclick='loadLocalScript(\"" + uuid + "\")'/><img src='chrome://coscripter/skin/images/run-in-sidebar.gif' onclick='loadLocalScript(\"" + uuid + "\", true)'/><img src='chrome://coscripter/skin/images/blank.png'/><img src='chrome://coscripter/skin/images/delete.png' width='12' height='12' style='vertical-align:30%' onclick='deleteLocalScript(\"" + uuid + "\")'/></td>"
		newTableElement.appendChild(row)
	}
	divForTableElement.replaceChild(newTableElement, scriptTableElement)
	newTableElement.setAttribute('id', "mylocalscripts")
	// sometimes the cursor remains as a wait cursor
	var welcomeBodyElement = doc.getElementById("welcomePageBody")
	welcomeBodyElement.style.cursor = 'default'
}

// sets the global uuidTitlePairs
function getLocalScriptTitles() {
	//debug("getLocalScriptTitles")
	var localScriptFiles = coScriptFolder.directoryEntries
	var file
	uuidTitlePairs = {}
	while (file = localScriptFiles.getNext()) {
		file.QueryInterface(CI.nsIFile)
		var fileName = file.leafName
		//debug("getLocalScriptTitles fileName is " + fileName)
		if (fileName && fileName.substring(0, 8) == "coscript") {
			var fileUUID = fileName.substring(8)
			fileTitle = getCoscriptFileTitle(file)
			if (fileTitle) uuidTitlePairs[fileUUID] = fileTitle
		}
	}
}

// Read Title from the contents of the file
// However, if the contents show that the user never explicitly saved this script,
//return false so that this entry won't be included in the list of Local Scripts displayed on the welcome page
// Modernized JavaScript for reading a file's content
async function getCoscriptFileTitle(file) {
	try {
		const fileHandle = await file.getFileHandle();
		const fileStream = await fileHandle.getFile();

		// Read up to 200 characters from the file
		const reader = new FileReader();
		reader.onload = (event) => {
			const text = event.target.result;
			console.log("File content:", text.slice(0, 200));
		};

		reader.onerror = (error) => {
			console.error("Error reading file:", error);
		};

		reader.readAsText(fileStream);
	} catch (error) {
		console.error("Failed to get file content:", error);
	}

	var savedPVal = null
	var savedPStartIndex = str.indexOf('savedP')
	if (savedPStartIndex != -1) savedPVal = str.substring(savedPStartIndex + 8, savedPStartIndex + 13)
	//debug("getCoscriptFileTitle has savedPVal of " + savedPVal)
	if (savedPVal == "false") return null

	var titleEndIndex = str.indexOf("{")
	var title = str.substring(0, titleEndIndex)
	return title
}

/*
// Usage example:
// Attach this function to a file input element or use with the File System Access API.
const fileInput = document.querySelector('#fileInput');
fileInput.addEventListener('change', (event) => {
	const file = event.target.files[0];
	if (file) {
		getCoscriptFileTitle(file);
	}
});
*/


//////////////////////////////////////////////////////
//		UUID
//////////////////////////////////////////////////////
// When a procedure is loaded from Koalescence, there is metadata for its procedure id, 
//but not for the corresponding coScript's UUID. 
// There is a local 'idUuidPairs" file which lists the corresponding UUID for any procedure which has been previously loaded (or created) locally
function getUuidFromId(id) {
	var u = Utils
	// Read in the idUuidPairs
	//debug("getUuidFromId:")
	var data = u.readFile(idUuidPairsFile)
	if (!data) return null
	idUuidPairs = JSON.parse(data)	// This is a global
	//debug("getUuidFromId: read in the uuid pairs file. Got " + idUuidPairs)
	// If the currentProcedure's id is in idUuidPairs, 
	//return the corresponding coScript UUID
	var uuid = idUuidPairs[id]
	return uuid
}

function addIdUuidPair(id, uuid) {
	if (!id || !uuid) return;
	var u = Utils
	var idUuidPairs = {}

	// Read in the idUuidPairs file
	var data = u.readFile(idUuidPairsFile)
	//if (u.emptyObjectP(idUuidPairs)) debug("addIdUuidPair: idUuidPairs global object is empty")
	if (!data) {
		idUuidPairs[id] = uuid
		_saveIdUuidPairs(idUuidPairs)
	}
	else {
		idUuidPairs = JSON.parse(data)
		if (!idUuidPairs[id] || idUuidPairs[id] != uuid) {
			idUuidPairs[id] = uuid
			_saveIdUuidPairs(idUuidPairs)
		}
	}
}

// _saveIdUuidPairs is a private method.  Use getPair (ie getUuidFromId) and setPair (ie addIdUuidPair).
function _saveIdUuidPairs(idUuidPairs) {
	//save the procedure Id and coScript UUID  pairs to the local file	
	//debug("saveIdUuidPairs")
	if (!idUuidPairs) return;
	var u = Utils
	var idUuidPairsJSON = ""
	try {
		idUuidPairsJSON = JSON.stringify(idUuidPairs)	// For FFox 3.5+
		//debug("local-save: saveIdUuidPairs: idUuidPairsJSON is " + idUuidPairsJSON)
	} catch (e) {
		debug("local-save: saveIdUuidPairs: Error encoding idUuidPairs: " + e)
	}
	if (u.emptyObjectP(idUuidPairs)) {
		debug("local-save: saveIdUuidPairs: creating a new, empty idUuidPairsFile file")
	}
	else if (idUuidPairsJSON && idUuidPairsJSON.length < 38) {
		debug("local-save: saveIdUuidPairs: ERROR: about to trash the idUuidPairsFile file")
		return;
	}
	try {
		fScriptStream.init(idUuidPairsFile, 0x02 | 0x08 | 0x20, 0x664, 0)
		fScriptStream.write(idUuidPairsJSON, idUuidPairsJSON.length)
		fScriptStream.close()
	} catch (e) {
		debug("local-save: saveIdUuidPairs: Error writing idUuidPairs file: " + e)
	}
}


////////////////////////
//		Coscript Object
////////////////////////
// A Coscript is a more extensive object than a Procedure, which only deals with slop.
//It is an instantiation created by generalizing the recorded script 
//  and instantiating the generalization in the current context.
// [The Coscript object used to contain all executions (and recordings) of a script]
function Coscript() {
	this.UUID = null
	this.savedP = true	// always true for local scripts
	this.procedure = null
}

Coscript.prototype.getUUID = function () {
	return this.UUID
}

Coscript.prototype.setUUID = function (id) {
	this.UUID = id
}

Coscript.prototype.getTitle = function () {
	return this.procedure.getTitle()
}

Coscript.prototype.getBody = function () {
	return this.procedure.getBody()
}




