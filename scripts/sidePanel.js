// utilsPanel.js, labelerPanel.js, parser.js, compiler.js, saveAndLoad.js, previewer.js, editor.js, commandPanel.js, commandProcessor.js, execEnvPanel.js, sidePanel.js, runnerPanel.js
// are loaded into the sidePanel by sidePanel.html

/* *************  TryIt  ***********
const tryitButton = document.getElementById("myTryitButton")
tryitButton.addEventListener("click", tryit);

function tryit() {
	let coscript1 = {
		uuid: "sjfuehfyyegsm",
		title: "titleAlpphalinesfew",
		script: 'go to "https://en.wikipedia.org/wiki/Eve_Hewson"'
	}

	initializeCoscriptStorage()
		.then(tryHarder)

	async function tryHarder() {
		retrieveCoscript("skdfuenrkvhcywsjrbgtnc")	// american dream
		storeCoscriptData("sjfuehfyyegsm", "titleAlpphalinesfew", 'go to "https://en.wikipedia.org/wiki/Eve_Hewson"')
		retrieveCoscript("sjfuehfyyegsm")	// titleAlpphalinesfew
	}

}

// ***************
// ***************
// ***************
*/

/* CONTENTS ////////////////////////////////////////////// 
//	call onLoad 
//	Set up Messaging
//			Send messages to contentScript
// 			Receive messages from contentScript
//      		addCommandToScript
//	Global Variables
//
//++++++++++++++++++++++++++++++++++++++++++++++
//	Initializing the sidebar
//		onSidebarLoad
// 			initializeSidebar
//			createExecutionEngineWithCallBacks
//
//++++++++++++++++++++++++++++++++++++++++++++++
//	Loading a Procedure into the sidebar					
//			Procedure Object
//				getBodyLines
//			loadProcedure.
//			loadProcedureData
//			compileScript
//		initScriptMode
//		loadProcedureHandlers
//		******
//		loadProcedureIntoInteractor
//		loadProcedureStepsIntoInteractor
//		determineSubroutines
//
//++++++++++++++++++++++++++++++++++++++++++++++
//	Editor (aka Procedure Interactor) functions
//			delayedInteractorListener
//				getInteractorLines
//			previewCurrentLine
//
//++++++++++++++++++++++++++++++++++++++++++++++
//	Sidebar UI
//		onNew, onOpen
//		onStep
//		onRun
//		onRecord
//
//		getRunnerData
//		startRunning, stopRunning
//		startRecording, stopRecording
//
//++++++++++++++++++++++++++++++++++++++++++++++
//	Script Utilities
//		decorateTextBox
//		setScriptVariables
//		showWelcomePageButtons
//		Sidebar Button Handlers
//		More Utilities
//		Main Coscripter Windows
///////////////////////////////////////////////// 
*/

window.addEventListener('load', onSidebarLoad);

//		Set up Messaging
//			Send messages to contentScript
async function tellContentScript(message, arg) {
	const [tab] = await browser.tabs.query({ active: true, currentWindow: true }); // lastFocusedWindow: true });
	console.log("sidePanel tellContentScript: currentWindow has tab.id = " + tab.id)
	// if sending a goto message ...
	let commandText = arg.interactorLines[arg.currentLineNumber]
	executingGoToP = (commandText.indexOf("go to") != -1)
	browser.tabs.sendMessage(tab.id, { message: message, arg: arg });
}

// 			Receive messages from contentScript
//      		addCommandToScript
/* 1) Receive addCommandToScript message from contentScript:
// 	contentScript's command-generator's generateCommand 
//	sends this message to  
// 	our (sidePanel's) command-processor's addCommandToScript
// 2) Receive "completed goTo execution" message from contentScript's
// utils.js goToUrl:
// browser.runtime.sendMessage({action: "completed goTo execution", command: 'goToUrl', currentState: 'EXECUTING'})
// 3) Receive "content page loaded" so I can wait after receiving "completed goTo execution" before running runner.stepExecute
*/
function handleMessageFromContentScript(message, sender, sendResponse) {
	if (message.action === 'receiveGeneratedCommand') {
		addCommandToScript(message.commandObj)
	} else if (message.action === 'completed goTo execution') {
		console.log("received 'completed goTo execution' from contentScript")
		completedGoToP = true;
	} else if (message.action === 'goto content page loaded') {
		console.log("sidePanel received 'goto content page loaded' from the (new) contentScript, with " + message.title)
		completedGoTo()
	} else if (message.action === 'step executed') {
		console.log("sidePanel received 'step executed' from contentScript")
		if (!executingGoToP)
			runner.stepExecutedCallback()
	}
	sendResponse({ response: 'Response from sidePanel' });
}
browser.runtime.onMessage.addListener(handleMessageFromContentScript);

var executingGoToP;	// set by tellContentScript
var completedGoToP = false;
function completedGoTo() {
	if (!completedGoToP) return;
	completedGoToP = false;
	runner.stepExecutedCallback()
}

//  ******TEMPORARY
function logTabs(windowInfo) {
	return;

	for (const tabInfo of windowInfo.tabs) {
		console.log(tabInfo.url);
	}
}

function onError(error) {
	console.error(`Error: ${error}`);
}

//++++++++++++++++++++++++++++++++++++++++++++++
/////////////////////////////////////////////////
//	Global Variables
/////////////////////////////////////////////////
var coscripter = []
// a search shows that coscripter.  is used a lot -- where it is assumed to be a window
//var coscripter = window.top.coscripter	// mainChromeWindow's coscripter object (from coscripter-browser-overlay.js)
coscripter.db = []
var currentProcedure = null //new Procedure() ;
var currentCoscript = null //PbD uses a Coscript object, which is richer than the Procedure object

// Editor
var procedureInteractor = null
var currentScriptExecutionNumber = -1	// Keep a count of every time the current script has been loaded into this user profile.  Used by abstracter to save all executed actions.
var currentActionNumber = 0	// After loading a script, each executed or recorded action (i.e. PerformedStep) is numbered
var lastExecutedLineNumber = -1	// Whenever a line is executed, runner.findTargetAndExecuteStep notes the editor's LineNumber. Then receiveRecordedCommand knows which line was executed to produce the recordedCommand.f
var edited = false

// Saving and Loading
var uuidTitlePairs = {}	//a pairing  of local coscript file UUIDs with their corresponding coscript Titles
var runnerUpToDateP = false	// Similar to "edited", but edited gets reset after a Save, and runnerUpToDateP gets reset when the script is reloaded
var loadingScript = -1	// used to suppress onChange events in the Editor

// Stepping and Running
var coscripterWindowId = 0	// used to assign a number to windows in the order in which they are encountered in a script. Reset by loadProcedureData. Incremented by receiveRecordedCommand in command-processor.
var previousCommand = null	//a command object. Used by insertCommand in command-processor
var recorder = null
var recordingP = false

var runnerData;

//++++++++++++++++++++++++++++++++++++++++++++++
/////////////////////////////////////////////////
//	Initializing the sidebar
// 		(onSidebarLoad, initializeSidebar, onSidebarUnload)
/////////////////////////////////////////////////
////////////////////////////////////////////////////////////////////////////////
///////////++++++++++++++++++++++++++++++++++++
// Called every time the sidebar is opened.
//		onSidebarLoad
function onSidebarLoad() {
	initializeProcedureInteractor();
	//initializeDatabase();

	// Initialize storage on extension load.  Put in worker script, or sidePanel.js onSidebarLoad?
	initializeCoscriptStorage();

	showWelcomePageButtons();
	/* if (!isProcedureLoaded()) {
		// When there is no current procedure loaded, load welcome page
		loadWelcomePage(true);	// changed to true for localWelcomePage (AC)
	}
	*/
}

function loadWelcomePage(refreshP) {
	var welcomePage = getWelcomePage();
	var welcomeTitle = "welcome"
	var coscripterName = "Coscripter"

	// Load favorites/relevant scripts from koalesence if connected
	welcomePage.collapsed = false;
	coscripter.setSidebarTitle(welcomeTitle, coscripterName);
	if (refreshP) {
		if (welcomePage.contentDocument.getElementById("myscripts")) welcomePage.webNavigation.reload(0);
		else displayLocalScriptList(welcomePage)
	}
}

function initializeDatabase() {

	var coscripterName = "Coscripter"
	var emailAddress = "e-mail address";
	var putSecretStuffAfterThisLine = "put secret stuff after this line"
	var changeMe = "CHANGE_ME"

	coscripter.db.init();
	coscripter.db.load();

	var database = document.getElementById("personaldb");
	database.value = coscripter.db.data;
	coscripter.db.addListener(database);
	database.addEventListener("change", function (e) {
		coscripter.db.update(database);
		databaseListener(e);
	}, false);

	// If there is nothing in the database, set it to a default value
	if (coscripter.db.data == "") {
		// TL: we cannot prompt the user here on startup because it blocks.
		// This causes the start page to decide that Koalescence is not available, and display the wrong content on initial startup.
		//database.value = emailAddress + " = " + changeMe + "\n" + "\n" + "---" + putSecretStuffAfterThisLine + "---\n" + "\n";
		database.value = emailAddress + " = " + changeMe + "\n" + "\n";
		coscripter.db.update(database);
	}
}

function initializeToolbarButtons() {
	showWelcomePageButtons();
}

function onResize(e) {
	// return if this gets called after the sidebar is already closed
	if (!e.currentTarget.coscripter || !e.currentTarget.coscripter.isSidebarVisible()) return;
	//runner.previewStep();
}


// warnUnsavedChanges
function showUnSavedDialog(message) {
	// Set the dialog message dynamically
	let dialogMessage = document.getElementById('dialogMessage');
	dialogMessage.innerText = message;  // or .textContent for non-HTML content

	// Show the dialog
	let dialog = document.getElementById('unSavedDialog');
	dialog.showModal();
}

// Close the dialog when clicking the close button
document.getElementById('closeUnSavedDialog').addEventListener('click',
	function () {
		document.getElementById('unSavedDialog').close();
	});




// Return true iff we should try to abort the closedown process that resulted in this warning.  
// This is also called from coscripter-browser-overlay when the sidebar is toggled shut.
function warnUnsavedChanges() {
	if (edited) {
		showUnSavedDialog("Save changes?" + "Your script has unsaved changes");
		/*
		if (ret == 0) {
			return !saveProcedure();
		} else if (ret == 1) { // user pressed cancel, so don't kill the window
			return true;
		} else if (ret == 2) { // go ahead and close the window and set the edited flag to false so that we don't see the warn dialog again once we've chosen "don't save"
			edited = false;
			return false;
		}
		*/
	} else {
		return false;
	}
	return false;
}

function onSidebarUnload() {
	// Clean up after the last step if necessary
	//cleanupAfterStepExecution();

	// Stop listening to database
	var database = document.getElementById("personaldb");
	if (coscripter.db) coscripter.db.removeListener(database);


	// Stop recording
	stopRecording();

	unloadProcedureHandlers();
}

//			createExecutionEngineWithCallBacks
function createExecutionEngineWithCallBacks() {

	//  **** WORK HERE
	return;
	/*
		console.log("starting createExecutionEngineWithCallBacks")
		var pI = procedureInteractor
		var _this = this;
	
		// add a test here to see if the listeners have already been added (e.g. if the sidebar is closed and re-opened)
	
		//runner.initialize(contentBrowser, coscripter.db)
		//previewer.db = coscripter.db
	
		runner.setListener(runner.EVENTS.CURRENT_STEP_SET, function (stepnum, cmd) {
			pI.setCurrentLineNumber(stepnum)	// update the currentLine in the editor
			previewCurrentLine()
		});
	
		runner.setListener(runner.EVENTS.STEP_READY, function (stepnum, cmd) {
			// Yule tells receiveRecordedCommand when a user action is performed, so it can auto-advance if the user performed the current step by hand
			// When executing a step, unregister Yule, so the executed action won't get mis-interpreted as a manual user action.
			unRegisterToReceiveRecordedCommands();
	
			periodicPreviewer.stop()	// TL: disable periodic previewer while we are executing
		});
	
		runner.setListener(runner.EVENTS.STEP_EXECUTED, function (stepnum, cmd) {
			// TL: re-enable recording after completing the step
			if (!contextP()) registerToReceiveRecordedCommands();
			// AC: turn off generation of PerformedSteps
			else getPbDCommandGenerator().removeListener(receiveGeneratedCommandForPbD)
	
			// Mark current line executed
			var currentLine = pI.getLineWithNumber(stepnum)
			setLineExecuted(currentLine)
			cmd.clearPreview() // Clear preview of last-executed command
			periodicPreviewer.restart()
		});
	
		runner.setListener(runner.EVENTS.STEPPED, function () {
			// This gets called in commandExecutedCallback when you are Stepping, after advanceStep. 
			stopRunning()
			previewCurrentLine()
		});
	
	
		//          *** ToDo: implement statusDisplay().displayStatus  ***
		// 	For Now:
		function displayStatus(msg, more) {
	
		}
	
	
		runner.setListener(runner.EVENTS.SCRIPT_FINISHED, function () {
			stopRunning()
			//debug("in sidebar createExecutionEngineWithCallBacks' stopRunning: SCRIPT_FINISHED")	 			
			// left over from pre-execution-engine functions. May need to be reinstated: vvv
			// Clear out the preview from the last step before moving the execution cursor back to the first step
			if(this.currentCommand!= null){ this.currentCommand.clearPreview(); }		
			// This causes the preview to be refreshed, which causes the notification area to display "click step or run"
			clearExecutedSteps();	// Reset execution counter so runs are logged again
			//  ^^^
			// Set the notification area to "Done" after moving the cursor up to the top
			pI.setCurrentLineNumber(0)
			displayStatus(previewer.EXECUTION_COMPLETED, null);
		});
	
		runner.setListener(runner.EVENTS.SLOP_CHANGED, function (stepnum, cmd, text) {
			// Called when runner changes which scratchtable row is currently being used 
			pI.setCurrentLineNumber(stepnum)
			pI.replaceCurrentLine(text)
		});
	
		runner.setListener(runner.EVENTS.YOU_COMMAND, function (cmd, continueMethod) {
			stopRunning()
		});
	
		runner.setListener(runner.EVENTS.ERROR, function (stepnum, cmd, errorString) {
			stopRunning()
			//debug("in sidebar createExecutionEngineWithCallBacks' stopRunning: Error listener for " + "Step " + stepnum + ": " + errorString)	
			errorMsg(errorString)
		});
		*/
}


//++++++++++++++++++++++++++++++++++++++++++++++
/////////////////////////////////////////////////
//	Loading a Procedure into the sidebar					
/////////////////////////////////////////////////

///////////////////////////////////
//			Procedure Object
///////////////////////////////////
function Procedure(json) {
	if (json) {
		this.initializeProcedure(json);
	} else {
		this.scriptJson = {
			'id': null,
			'body': null,
			'title': null,
			'private': false,
		};
	}

	this.currentRowIndex = -1;

	return this;
}

Procedure.prototype = {
	scriptJson: null,
	initializeProcedure: function (json) {
		this.scriptJson = json;
	},
	setId: function (id) {
		this.scriptJson['id'] = id;
	},
	getId: function () {
		return this.scriptJson['id'];
	},
	isPrivate: function () {
		return this.scriptJson['private'];
	},
	setPrivate: function (privateval) {
		this.scriptJson['private'] = privateval;
	},
	setSaveUrl: function (url) {
		this.scriptJson['coscripter-save-url'] = url;
	},
	getSaveUrl: function () {
		return this.scriptJson['coscripter-save-url'];
	},
	getBody: function () {
		return this.scriptJson['body'];
	},
	setBody: function (body) {
		this.scriptJson['body'] = body;
	},
	getTitle: function () {
		return this.scriptJson['title'];
	},
	setTitle: function (title) {
		this.scriptJson['title'] = title;
	},
	getJSONUrl: function () {
		return this.scriptJson['coscript-json-url'];
	},
	setJSONUrl: function (url) {
		this.scriptJson['coscript-json-url'] = url;
	},
	getCreator: function () {
		if (this.scriptJson.hasOwnProperty('creator') &&
			this.scriptJson['creator'].hasOwnProperty('email')) {
			return this.scriptJson['creator']['email'];
		} else {
			return null;
		}
	},
	getCreatorName: function () {
		if (this.scriptJson.hasOwnProperty('creator') &&
			this.scriptJson['creator'].hasOwnProperty('name')) {
			return this.scriptJson['creator']['name'];
		} else {
			return null;
		}
	},
	getSessionUser: function () {
		if (this.scriptJson.hasOwnProperty('session_user') &&
			this.scriptJson['session_user'].hasOwnProperty('email')) {
			return this.scriptJson['session_user']['email'];
		} else {
			return null;
		}
	},
	getBody: function () {
		return this.scriptJson['body'];
	},
	//				getBodyLines
	getBodyLines: function () {
		var scripttext = this.scriptJson['body'];
		var text = scripttext.replace(/[\r\n]+$/, "")	//get rid of final newlines
		//var lines = scripttext.split(/\r?\n+/);
		var lines = text.split(/[\r\n]+/)
		return lines;
	}
};

function isProcedureLoaded() {
	return currentProcedure != null;
}

///////////////////////////////////
//			loadProcedure.
/////////////////////////////////////
// *** NOT for local scripts
function loadProcedure(procedureJSONUrl, run) {
	// First check if script has unsaved changes
	if (warnUnsavedChanges()) {
		return;
	}

	// Tell the user the script is loading
	statusDisplay.setStatus("loading")

	// Pull out script variables if present
	var qindex = procedureJSONUrl.indexOf('?');
	var scriptvars = null;
	if (qindex != -1) {
		// If there are script variables
		scriptvars = procedureJSONUrl.substring(qindex + 1,
			procedureJSONUrl.length);
		procedureJSONUrl = procedureJSONUrl.substring(0, qindex);
	}

	loadProcedureData()

}

//			loadLocalProcedureData
// A modified version of the old loadProcedureData that was used for loading both from local and from wiki
// uuid is passed in by loadLocalProcedure when loading a locally saved file
function loadLocalProcedureData(data, runP, params, uuid) {
	var clickStepOrRun = "Click Step Or Run"

	try {
		var scriptdata = JSON.parse(data)
	} catch (e) {
		alert('The Coscripter script you attempted to load is formatted ' +
			'incorrectly.\nThis may be due to a stale bookmark from an ' +
			'older version of Coscripter.\n' +
			'Please update your bookmark and try again')
		return;
	}

	currentProcedure = new Procedure(scriptdata)
	setProcedureTitle(currentProcedure.getTitle())// possibly initialize the view with currentProcedure in the future 	 

	// Populate "Params" tab with script variables
	if (params !== null) setScriptVariables(params)
	else setScriptVariables(null) // Clear out script variables

	coscripterWindowId = 0
	var contentBrowser = Utils.setInitialContentBrowser(window)
	var contentWindow = contentBrowser.contentWindow
	var contentDocument = contentWindow.document

	loadProcedureIntoInteractor(currentProcedure.getBody())

	// The Coscript object stores richer information than the Procedure object

	if (!uuid) {
		var id = currentProcedure.getId()
		if (id) uuid = getUuidFromId(id)
	}
	getCurrentCoscriptForCurrentProcedure(uuid)

	loadProcedureHandlers()

	var cmds = compileScript()
	runner.loadScript(cmds, coscripter.db)

	//previewCurrentLine(false)	// Immediately process first line

	if (!runP) statusDisplay.setStatus(clickStepOrRun)
	else onRun(true)
}	// end of loadLocalProcedureData


//					OLD
//			loadProcedureData
// This function is called when a script is loaded into the sidebar
// params is a string in URL query format (e.g. "foo=bar&baz=boo")
// representing parameters to use during script execution.
// uuid is passed in by loadLocalProcedure when loading a locally saved file
function loadProcedureData(data, runP, params, uuid) {
	var clickStepOrRun = "Click Step Or Run"

	initScriptMode()
	try {
		var scriptdata = JSON.parse(data)
	} catch (e) {
		alert('The Coscripter script you attempted to load is formatted ' +
			'incorrectly.\nThis may be due to a stale bookmark from an ' +
			'older version of Coscripter.\n' +
			'Please update your bookmark and try again')
		return;
	}

	currentProcedure = new Procedure(scriptdata)
	setProcedureTitle(currentProcedure.getTitle())// possibly initialize the view with currentProcedure in the future 	 

	// Populate "Params" tab with script variables
	if (params !== null) setScriptVariables(params)
	else setScriptVariables(null) // Clear out script variables

	coscripterWindowId = 0
	var contentBrowser = Utils.setInitialContentBrowser(window)
	var contentWindow = contentBrowser.contentWindow
	var contentDocument = contentWindow.document

	loadProcedureIntoInteractor(currentProcedure.getBody())

	// The Coscript object stores richer information than the Procedure object

	if (!uuid) {
		var id = currentProcedure.getId()
		if (id) uuid = getUuidFromId(id)
	}
	getCurrentCoscriptForCurrentProcedure(uuid)

	loadProcedureHandlers()

	var cmds = compileScript()
	runner.loadScript(cmds, coscripter.db)

	//previewCurrentLine(false)	// Immediately process first line

	if (!runP) statusDisplay.setStatus(clickStepOrRun)
	else onRun(true)
}	// end of loadProcedureData

//			compileScript
function compileScript() {
	try {
		//var procedureLines = currentProcedure.getBodyLines()
		//var procedureCmds = compiler.compile(procedureLines)
		var interactorLines = getInteractorLines()
		var cmds = compiler.compile(interactorLines)
	} catch (e) {
		if (Preferences.DO_CONSOLE_DEBUGGING) console.log("sidePanel: " + "compileScript Error: " + e)
	}
	return cmds
}

//		initScriptMode
function initScriptMode() {
	/* var browser = getWelcomePage();
	var body = browser.contentDocument.getElementById("welcomePageBody");
	if (body) {
		// TL: sometimes the browser.contentDocument is empty and has no body -- I don't understand why.
		body.setAttribute("class", "loading");
	}
		*/

	// Set up the run mode buttons just in case we were in the middle of a step before; 
	// this call re-enables the step/run buttons and disables the stop button
	stopRunning();

	edited = false;
	//runner.stop();

	procedureInteractor.edit();	// Make sure it's in edit mode by default
	showEditModeButtons();	// Enable procedure edit/run buttons

	showWelcomePage(false);	// Hide welcome page, if visible
	showProcedureInteractor(true);	// Show procedure interactor browser  
}

// When there is a procedure in the sidebar, we want to be notified whenever the content changes in the currentWindow, 
// or a different Tab is selected, so that we can refresh the preview highlighting.
//		loadProcedureHandlers
function loadProcedureHandlers() {
	// Attach to the recorder here so that we can either record user actions, or follow along as user does actions manually
	registerToReceiveRecordedCommands();
	if (recordDialogsP()) {
		//yule().subscribe(executeModalCommands, "DialogCreateEvent");	
		// defined in command-processor
	}
	// TL: register for events that change the current tab or finish loading the page or mutate the DOM
	//yule().subscribe(pageWasUpdated, "TabChangeEvent");
}

// This should be called when a script is unloaded from the sidebar (e.g., on sidebar close, or when the Home button is clicked).
function unloadProcedureHandlers() {
	// Clear any previous interpretation preview
	//runner.clearPreview();

	// Save off any data collected when executing steps of the script
	if (contextP()) saveCurrentCoscriptLocally();

	// Remove recorder listener
	unRegisterToReceiveRecordedCommands();
	if (recordDialogsP()) {
		//yule.unsubscribe(executeModalCommands, "DialogCreateEvent");
	}

	//yule.unsubscribe(pageWasUpdated, "TabChangeEvent");
}

// Page update callback
function pageWasUpdated(event) {
	previewCurrentLine(false);
}

//		loadProcedureIntoInteractor
function loadProcedureIntoInteractor(body) {
	var pI = procedureInteractor
	try {
		// Clear interactor box
		pI.setValidate(false);
		pI.setInteract(false);
		pI.setText("");

		var c = loadProcedureStepsIntoInteractor(body);

		pI.setValidate(true);
		pI.setInteract(true);
		pI.showCursor();
		pI.blinkCursor();
		pI.setCurrentLineNumber(0)
	} catch (e) {
		if (Preferences.DO_CONSOLE_DEBUGGING) console.log("sidePanel: " + 'Error loading script: ' + e.message + '\n');
	}
}

//		loadProcedureStepsIntoInteractor
function loadProcedureStepsIntoInteractor(body) {
	var steps = body.split("\n");
	var c = 0;
	var preceedingNewLine = false;
	var commentInProgress = false;

	if (subroutineP()) {
		var slopArray = determineSubroutines(steps);
		var conceptVisibleFlag = false;
		for (var i = 0; i < slopArray.length; i++) {
			var txt = slopArray[i];
			// Remove any remaingin \r, if needed
			txt = txt.replace(new RegExp("\r", "g"), '');
			var slop = txt;
			var indent1 = extractIndent(txt);

			if (indent1 == 0 && txt.indexOf('Begin') != -1) {
				// it is the starting of a subroutine
				conceptVisibleFlag = true;
			}

			if (indent1 == 0 && txt.indexOf('End') != -1) {
				// it is the end of a subroutine
				conceptVisibleFlag = false;
			}

			if (!preceedingNewLine && txt == "") {
				preceedingNewLine = true;
				continue;
			}
			else if (commentInProgress && txt == "") {
				preceedingNewLine = false;
				commentInProgress = false;
				continue;
			}

			if (isSlopComment(txt)) {
				if (txt.indexOf('End') == -1) {
					commentInProgress = true;
					if (c > 0)
						procedureInteractor.insertLine("", true);
					procedureInteractor.addCurrentLineType("comment");
					if (txt.indexOf('Begin') != -1)
						procedureInteractor.insertHTML("" + txt.substring(6));
					else procedureInteractor.insertHTML("" + txt);
					c++;
				}

			}
			else if (isSlopStep(txt)) {
				if (c > 0 || preceedingNewLine)
					procedureInteractor.insertLine("", true);
				preceedingNewLine = false;
				commentInProgress = false;

				var indent = extractIndent(txt);
				for (var k = 0; k < indent; k++)
					procedureInteractor.increaseCurrentLineIndent();

				if (conceptVisibleFlag) {
					procedureInteractor.increaseCurrentLineIndent();
				}
				procedureInteractor.insertHTML(extractStep(txt));
				c++;
			}
		}
	} else {
		for (var i = 0; i < steps.length; i++) {
			var txt = steps[i];
			// Remove any remaingin \r, if needed
			txt = txt.replace(new RegExp("\r", "g"), '');
			var slop = txt;

			if (!preceedingNewLine && txt == "") {
				preceedingNewLine = true;
				continue;
			}
			else if (commentInProgress && txt == "") {
				preceedingNewLine = false;
				commentInProgress = false;
				continue;
			}

			if (isSlopComment(txt)) {
				commentInProgress = true;
				if (c > 0)
					procedureInteractor.insertLine("", true);
				procedureInteractor.addCurrentLineType("comment");
				procedureInteractor.insertHTML("" + txt);
				c++;
			}
			else if (isSlopStep(txt)) {
				if (c > 0 || preceedingNewLine)
					procedureInteractor.insertLine("", true);
				preceedingNewLine = false;
				commentInProgress = false;

				var indent = extractIndent(txt);
				for (var k = 0; k < indent; k++)
					procedureInteractor.increaseCurrentLineIndent();
				procedureInteractor.insertHTML(extractStep(txt));
				c++;
			}
		}
	}
}	// end of loadProcedureStepsIntoInteractor

//		determineSubroutines
function determineSubroutines(steps) {
	var model = coscripterConceptLearner.loadConceptModels();

	var logArray = new Array();
	var p = getParserComponent();

	var detectedConcept = null;
	var conceptFlag = false;
	var treeindex = 0;

	var conceptSlopArray = new Array();

	var slopsteps = new Array();

	try {
		for (var i = 0; i < steps.length; i++) {
			if (steps[i] != null && steps[i].length > 5) {
				slopsteps.push(steps[i]);
			}
		}
	} catch (e) {
		if (Preferences.DO_CONSOLE_DEBUGGING) console.log("sidePanel: " + "I got first exception");
	}

	try {
		for (var i = 0; i < slopsteps.length; i++) {
			var conceptlastindex = i;

			try {
				for (var j = slopsteps.length - 1; j >= i; j--) {
					var logSlopArray = new Array();
					var labelstr = "";
					var actionPattern = "";

					try {
						var patternArray = new Array();

						for (var k = i; k <= j; k++) {


							var indent = extractIndent(slopsteps[k]);


							if (slopsteps[k].length > 5 && indent > 0) {
								var curslop = slopsteps[k].substring(2);
								logSlopArray.push(slopsteps[k].substring(2));

								var parser = new p.Parser(curslop, null);

								var cmd = parser.parse();
								var targetLabel = cmd.getTargetLabel();

								if (targetLabel != null && targetLabel.length > 0) {
									var words = targetLabel.split(/[^\w]/);
									var actionlabel = words[0];
									if (k > i) {
										actionPattern += " " + actionlabel;
									}
									else {
										actionPattern += actionlabel;
									}
								}
								patternArray.push(curslop);
							}
						}

					}
					catch (e) {
						if (Preferences.DO_CONSOLE_DEBUGGING) console.log("sidePanel: " + "not good " + slopsteps[i] + " to " + slopstep[j]);
					}
					var newActionPattern = new Array();
					newActionPattern.push(actionPattern);

					try {
						detectedConcept = coscripterConceptLearner.determineConceptWithActionPattern(newActionPattern);
						if (detectedConcept != null) {
							conceptFlag = true;
							conceptlastindex = j;
							break;
						}
					}
					catch (e) {
						if (Preferences.DO_CONSOLE_DEBUGGING) console.log("sidePanel: " + "not good " + i + " to " + j + "concept" + detectedConcept);
					}
				}
			} catch (e) {
			}

			try {
				if (detectedConcept != null && conceptFlag) {

					for (var noconceptindex = treeindex; noconceptindex < i; noconceptindex++) {
						var txt = slopsteps[noconceptindex];
						// Remove any remaingin \r, if needed
						txt = txt.replace(new RegExp("\r", "g"), '');
						var slop = txt;
						conceptSlopArray.push(slop);
					}
					conceptSlopArray.push("Begin: " + detectedConcept);

					for (var conceptindex = i; conceptindex <= j; conceptindex++) {
						var txt = slopsteps[conceptindex];
						// Remove any remaingin \r, if needed
						txt = txt.replace(new RegExp("\r", "g"), '');
						var slop = txt;
						conceptSlopArray.push(slop);
					}
					conceptSlopArray.push("End: " + detectedConcept);

					i = conceptlastindex;
					treeindex = i + 1;
				}
			} catch (e) {
			}
		} // end i
	} catch (e) {
		if (Preferences.DO_CONSOLE_DEBUGGING) console.log("sidePanel: " + "Exception for i = " + i);
	}

	if (treeindex < slopsteps.length) {
		for (var noconceptindex = treeindex; noconceptindex < slopsteps.length; noconceptindex++) {
			var txt = slopsteps[noconceptindex];
			// Remove any remaingin \r, if needed
			txt = txt.replace(new RegExp("\r", "g"), '');
			var slop = txt;
			conceptSlopArray.push(slop);
		}
	}
	return conceptSlopArray;
}	// end of determineSubroutines

function isSlopComment(step) {
	if (isSlopEmpty(step))
		return true;
	else
		return step.match(/^[^\*]/);
}

function isSlopStep(step) {
	if (isSlopEmpty(step))
		return false;
	else
		return step.match(/^(\*+)\s/);
}

function isSlopEmpty(step) {
	step = Utils.trim(step);
	if (step == "" || step == "\r" || step == "\n")
		return true;
	else
		return false;
}

function extractStep(txt) {
	return txt.replace(/^(\*+)\s/, "");
}

function extractIndent(txt) {
	var indent = 0;
	for (var i = 0; i < txt.length; i++) {
		if (txt[i] == '*')
			indent++;
		else
			break;
	}
	return indent;
}

function isNewProcedure() {
	if (currentProcedure)
		return currentProcedure.getId() == null;
	else
		return true;
}


//++++++++++++++++++++++++++++++++++++++++++++++
/////////////////////////////////////////////////
//	Editor (aka Procedure Interactor) functions
/////////////////////////////////////////////////
// // The Procedure Interactor is the Script Editor  (i.e. the text area in the sidebar that contains the script text)
function initializeProcedureInteractor() {
	var procedureInteractorBody = document.getElementById("procedureInteractorBody");
	procedureInteractorBody.innerHTML = "";
	console.log("inside initializeProcedureInteractor")
	procedureInteractor = new editor.RichTextBox(window, procedureInteractorBody, "", null, null, null, true, false, false);	// gets every text change on a line
	procedureInteractor.setMultiLine(true);
	procedureInteractor.setListener(delayedInteractorListener);	// gets high-level editor changes: cursor movements, edit mode changes
	procedureInteractor.setInteract(false);
}

function onEditorBlur(event) {
	// send an onChange event
}

//			delayedInteractorListener
// This is called when something happens in the editor, like the cursor moves up/down or within a line, the user has made an edit, or created a new line
// NOTE: It is only called for user actions. Programmatic changes (e.g. when user clicks the Step button or the current line is advanced while Running) do not trigger delayedInteractorListener
function delayedInteractorListener(eventtype) {
	if (eventtype == editor.TEXT_CHANGE_EVENT) { // Set the edited flag to true so that the * appears in the sidebar
		edited = true;
		runnerUpToDateP = false
		updateSidebarTitle();
		onStop();	// If we are in run mode, we need to stop first
		previewCurrentLine(false);
	}
	else if (eventtype == editor.LINE_CHANGE_EVENT) {
		onStop();	// If we are in run mode, we need to stop first
		previewCurrentLine(false);
	}
	else if (eventtype == editor.LINE_MOVEMENT_EVENT) {
		// Unfortunately, clicking to move the cursor within a line triggers a LINE_CHANGE_EVENT rather than a LINE_MOVEMENT_EVENT (AC)
		// TL: we have to call previewCurrentLine because we need to redraw the colored box around the current line in the editor.
		// This is a workaround for the problem that I can't figure out how to tell the editor to draw the box in a certain color, 
		// I can only draw our own box on top of whatever it has drawn.
		previewCurrentLine(false);
	}
}

//				getInteractorLines
function getInteractorLines() {
	var pI = procedureInteractor
	var interactorLines = []
	for (var i = 0; i < pI.getLineCount(); i++) {
		var line = pI.getLineWithNumber(i)
		var lineIndent = pI.getLineIndent(i)
		var lineText = pI.getLineText(line)
		var fullLine = ""
		for (var j = 0; j < lineIndent; j++) {
			fullLine += "*"
		}
		if (lineIndent != 0) fullLine += " "
		fullLine += lineText
		interactorLines.push(fullLine)
	}
	return interactorLines
}

function databaseListener(e) {
	if (currentProcedure != null) {
		//runner.previewStep();
	}
}

//			previewCurrentLine
/**
 * Preview the currently selected line in the rich editor.
 * @param fromrefresh Boolean indicating this previewCurrentLine occurred as a result of a refresh (true) or is the original (false).
 */
function previewCurrentLine() {
	clearExecutedLines()
	var currentLineNumber = procedureInteractor.getCurrentLineNumber()


	//************* TEMPORARY ** */
	//	turn off previewing until I'm ready to fix it
	//previewer.previewStep(currentLineNumber)
}

function clearExecutedLines() {
	var currentLineNumber = procedureInteractor.getCurrentLineNumber()
	for (var i = currentLineNumber; i < procedureInteractor.getLineCount(); i++) {
		var line = procedureInteractor.getLineWithNumber(i)
		Utils.removeClass(line, "executing")
		//Utils.removeClass(line, "executed")
	}
}

function setLineExecuting(line) {
	if (line) {
		Utils.addClass(line, "executing");
	}
}

function setLineExecuted(line) {
	if (line) {
		Utils.removeClass(line, "executing");
		//Utils.addClass(line, "executed");
	}
}

function resetLineExecuting(line) {
	if (line) {
		Utils.removeClass(line, "executing");
	}
}

function setCurrentLineExecuting() {
	// Mark current line executing
	var currentLine = procedureInteractor.getCurrentLine();
	setLineExecuting(currentLine);
}

function resetCurrentLineExecuting() {
	// Mark current line not executing
	var currentLine = procedureInteractor.getCurrentLine();
	resetLineExecuting(currentLine);
}

//++++++++++++++++++++++++++++++++++++++++++++++
/////////////////////////////////////////////////
/////////////////////////////////////////////////
//	Sidebar UI
/////////////////////////////////////////////////
/////////////////////////////////////////////////
// //			onNew
function onNew() {
	currentProcedure = new Procedure();
	showProcedureInteractor(true);
	// Listen to procedure interactor events
	procedureInteractor.setValidate(true);
	procedureInteractor.setInteract(true);

	showEditModeButtons();

	// Initialize listeners when a script is in the sidebar
	loadProcedureHandlers();	//currently does nothing
	clearProcedureData();

	clearProcedureText();

	// Set the edited flag to false because it gets set to true when you
	// instantiate the richtext editor, so we have to override that here
	edited = false;
	// Also we should update the title bar to get rid of the *
	updateSidebarTitle();

	getCurrentCoscriptForCurrentProcedure()

	startRecording();
}

////////////////////////////////
//		onStep
////////////////////////////////
function onStep() {
	runner.inRunModeP = false
	doExecute()
}

//////////////////////////////
//		onRun
////////////////////////////////
function onRun() {
	runner.inRunModeP = true
	doExecute()
}

function doExecute() {
	if (recordingP) stopRecording();
	startRunning();
	//if (wasRecording) { runner.previewStep(); }

	let currentLineNumber = procedureInteractor.getCurrentLineNumber()
	if (!runnerUpToDateP) {
		let stepList = compileScript()
		//	currentLineNumber is called currentStepNumber in loadScript
		//var interactorLines = getInteractorLines()
		runner.initializeStateVariables(stepList, null, currentLineNumber)
		runnerUpToDateP = true
	}

	runnerData = getRunnerData()
	tellContentScript("compileAndExecuteStep", runnerData);
}

//////////////////////////////
//		onStop
function onStop() {
	// Turn the circle arrow into a regular arrow if it was a circle
	resetCurrentLineExecuting();

	// Clean up after the last step if necessary
	//cleanupAfterStepExecution();
	// vv no longer needed since sidePanel only feeds contentScript ohe command at a time
	//tellContentScript("doStopRunning")	// Tell Runner to stop

	/*
	// Stop browser load
	var browser = Utils.getBrowser(window);
	//browser.stop();	// This was driving me crazy. All you want to do is stop Coscripter, and the content page doesn't load (AC)
	// Cancel onSidebarLoad handler
	try {
		Utils.removePageLoadHandler(browser);
	} catch (e) {
	}
	*/

	stopRunning();
}

//////////////////////////////
//		onRecord
function onRecord() {
	var recordButton = document.getElementById("record");

	if (recordingP) {
		stopRecording();
		//runner.previewStep();
	}
	else {
		//runner.clearPreview();
		startRecording();
	}
}

//////////////////////////////
//		onCreateRows
function onCreateRows() {
	var createRowsButton = document.getElementById("createRows");
	//debug("in onCreateRows")
}


//////////////////////////////
//		getRunnerData
function getRunnerData() {
	return {
		//currentStepNumber: currentLineNumber,	
		// the same: just use currentLineNumber
		currentState: runner.currentState,
		inRunModeP: runner.inRunModeP,
		stopP: runner.stopP,
		autowaitTimeoutID: runner.autowaitTimeoutID,
		autowaitSecondsRemaining: runner.autowaitSecondsRemaining,
		currentLineNumber: procedureInteractor.getCurrentLineNumber(),
		interactorLines: getInteractorLines()
	}
}

// Note that doStep and doRun are in the runner.js contentScript (previously known as execEng)
// onRun sends the 'compileAndRun' message to contentScript; it calls doRun, which calls findTargetAndExecuteStep


//		startRecording
function startRecording() {
	console.log("in startRecording")
	const recordButton = document.getElementById("record")
	const recordImage = recordButton.querySelector("img");

	const recordingText = "recording"
	const recordingIsOn = "Recording Is On"

	if (recordingP) return;
	recordingP = true;
	recordImage.src = '../images/record-flashing.gif';
	//recordButton.image = "../images/record-flashing.gif";

	recordButton.alt = recordingIsOn;
	recordButton.tooltiptext = recordingIsOn;
	statusDisplay.setStatus(recordingText);
	tellContentScript("startRecording");
}

//		stopRecording
function stopRecording() {
	console.log("in stopRecording")
	const recordButton = document.getElementById("record")
	const recordImage = recordButton.querySelector("img");

	const recordingText = "Recording stopped"
	const recordingIsOff = "Recording is off"

	if (!recordingP) return;
	recordingP = false;
	//recordImage.src = "../images/record-grey.gif";
	//recordButton.image = "../images/record-grey.gif";
	//recordImage.src = ""; // Temporarily clear src
	//recordImage.src = "../images/record-grey.gif";
	recordImage.src = "../images/record-grey.gif?" + new Date().getTime();

	recordButton.alt = recordingIsOff;
	recordButton.tooltiptext = recordingIsOff;
	statusDisplay.setStatus(recordingText);
	tellContentScript("stopRecording");
}



//++++++++++++++++++++++++++++++++++++++++++++++
//	Script Utilities
//		decorateTextBox
//		setScriptVariables
//		showWelcomePageButtons
//		Sidebar Button Handlers
//		More Utilities
//		Main Coscripter Windows
//////////////////////////////
//		decorateTextBox
function decorateTextBox(div, text, target, pc) {
	var doc = div.ownerDocument;
	var textarea1 = doc.createElement("input");
	var textarea2 = doc.createElement("input");

	textarea1.value = "";
	textarea2.value = text;

	if (!pc.canExecute) {
		textarea2.style.color = "red";
	}
	else {
		textarea2.style.color = "green";
	}

	div.style.opacity = 1;
	var pos = Utils.getNodePosition(target, pc);
	div.style.left = "" + (pos.x - 3) + "px";
	div.style.top = "" + (pos.y - 3) + "px";
	div.style.width = "" + (pos.w + 6) + "px";
	div.style.height = "" + (pos.h + 6) + "px";

	textarea1.style.position = "absolute";
	textarea1.style.top = "3px";
	textarea1.style.left = "3px";
	textarea1.style.width = "" + (pos.w) + "px";
	textarea1.style.height = "" + (pos.h) + "px";

	textarea2.style.position = "absolute";
	textarea2.style.top = "3px";
	textarea2.style.left = "3px";
	textarea2.style.width = "" + (pos.w) + "px";
	textarea2.style.height = "" + (pos.h) + "px";

	div.appendChild(textarea1);
	div.appendChild(textarea2);

	textarea2.style.opacity = 0.5;
}

/**
 * Set the script variables tab to the stuff parsed out of vars, which is
 * assumed to be a string of the form "foo=bar&one=two&three=four"
 * If vars is null, hide the tab and remove the variables.
 */
//////////////////////////////
//		setScriptVariables
function setScriptVariables(vars) {
	var scriptvarstab = document.getElementById("scriptvarstab");
	if (vars === null) {
		// no variables; hide the tab
		var wasSelected = scriptvarstab.selected;
		scriptvarstab.collapsed = true;
		if (wasSelected) {
			// select a different tab
			document.getElementById("dbtabs").selectedIndex = 0;
		}
		dbtext = "";
		coscripter.db.removeOtherDB("scriptvars");
	} else {
		document.getElementById("scriptvarstab").collapsed = false;
		var hash = Utils.parseQueryParameters(vars);
		var dbtext = '';

		for (var key in hash) {
			var val = hash[key];
			dbtext += key + ' = ' + val + '\n';
		}

		document.getElementById("scriptvars").value = dbtext;
		coscripter.db.addOtherDB("scriptvars", dbtext);
	}
}

function onNone() {

}

//////////////////////////////
//		showWelcomePage
function showWelcomePage(showP) {
	var welcomePage = getWelcomePage();
	if (welcomePage) {
		if (showP) {
			welcomePage.collapsed = false;
		} else {
			welcomePage.collapsed = true;
		}
	}
}

//////////////////////////////
//		showProcedureInteractor
function showProcedureInteractor(showP) {
	var procedureInteractor = getProcedureInteractor();
	if (procedureInteractor) {
		if (showP) {
			procedureInteractor.collapsed = false;
		} else {
			procedureInteractor.collapsed = true;
		}
	}
}

//////////////////////////////
//		clearProcedureData
function clearProcedureData() {
	var defaultTitle = "(no title)"
	setProcedureTitle(defaultTitle);
}

function clearProcedureText() {
	procedureInteractor.setText("");
	//getSidePanelWindow().focus();
	procedureInteractor.edit();
	procedureInteractor.blinkCursor();
	procedureInteractor.increaseCurrentLineIndent();
}

function getProcedureText() {
	return procedureInteractor.getText();
}

function setProcedureTitle(title) {
	var procedureTitleTextBox = getProcedureTitleTextBox();
	procedureTitleTextBox.value = title;
	updateSidebarTitle();
}

function getProcedureTitle() {
	var procedureTitleTextBox = getProcedureTitleTextBox();
	return procedureTitleTextBox.value;
}

// Update the title displayed on the top line of the sidebar window
//////////////////////////////
//		updateSidebarTitle
function updateSidebarTitle() {
}
/*function updateSidebarTitle() {
	var sidebarBundle = document.getElementById("bundle-coscripter-sidebar")
	var published = sidebarBundle.getString("published")
	var recordingIsOn = sidebarBundle.getString("recordingIsOn")
	var coscripterName = sidebarBundle.getString("coscripterName")

	var procedureTitleTextBox = getProcedureTitleTextBox();
	var title = procedureTitleTextBox.value;

	var privateP = isProcedurePrivate();

	if (!privateP && !isNewProcedure())
		title += " " + published + " ";

	if (edited)
		title = "* " + title;

	//TODO: Update title from the sidebar	 
	coscripter.setSidebarTitle(title, coscripterName);
}
*/

//////////////////////////////
//		onOpen
/*
function onOpen() {
	const coscripterScripts = "coscripterScripts"
	const recordingIsOn = "recordingIsOn"

	// Show filePicker dialog on CoscripterScripts folder in CoscripterData folder in user's FFox profile folder
	filePicker.defaultExtension = htmlSuffix;
	filePicker.displayDirectory = coScriptFolder;
	filePicker.init(window, coscripterScripts, 0);
	if (!filePicker.show())
		loadProcedure(filePicker.file)
}
*/

//////////////////////////////
//		onSave
function onSave() {
	stopRecording();
	saveProcedure();
}

/* Edit & Cancel buttonss Not currently used
// When the user clicks the edit button, put the procedure interactor into
// edit mode
// Not currently used; no Edit button in sidebar
function onEdit() {
	procedureInteractor.edit();
	showEditModeButtons();
}

// Not currently used -- we have no cancel button in the sidebar
function onCancel() {
	var sidebarBundle = document.getElementById("bundle-coscripter-sidebar")
	var welcome = sidebarBundle.getString("status.welcome")

	if (procedureInteractor.editing && (!isNewProcedure())) {
		// currently in edit mode; leave edit mode but show the same script
		loadProcedure(currentProcedure.getJSONUrl());
	} else {
		showWelcomePage(true);
		showProcedureInteractor(false);
		loadWelcomePage(true);
		showWelcomePageButtons();
		statusDisplay.setStatus(welcome);
	}
}
*/

function onHome() {
	showWelcomePageButtons();
	displayAllScriptTitles()
}

function onHomeOld() {
	// First check if script has unsaved changes
	if (warnUnsavedChanges()) {
		return;
	}

	// Clean up after the last step if necessary
	//cleanupAfterStepExecution();

	// Stop recording
	stopRecording();
	// Do everything in onStop too
	onStop();

	unloadProcedureHandlers();

	var welcome = "Welcome"
	showWelcomePage(true);
	showProcedureInteractor(false);
	currentProcedure = null;
	procedureInteractor.setValidate(false);
	procedureInteractor.setInteract(false);

	// Hide Params tab
	setScriptVariables(null);

	loadWelcomePage(true);
	showWelcomePageButtons();
	statusDisplay.setStatus(welcome);
}

//////////////////////////////
//		isLineComment
function isLineComment(line) {
	return Utils.isClass(line, "comment");
}

function isLineStep(line) {
	return line.getAttribute("indent") != null;
}

function getLineIndentStars(line) {
	var indent = line.getAttribute("indent");
	if (indent) {
		var stars = "";
		for (var i = 0; i < indent; i++)
			stars += "*";
		return stars;
	}
	else
		return "";
}

function getComment(line) {
	var comment = procedureInteractor.getLineText(line);
	comment = "\n" + comment + "\n";
	return comment;
}

function getStep(line, saveData) {
	var step = procedureInteractor.getLineText(line);
	step = getLineIndentStars(line) + " " + step;
	return step;
}

function hasOriginalData(line, step) {
	var originalKey = line.getAttribute("key");
	if (!originalKey)
		return false;

	var slopKey = getDatabaseKey(step);
	if (originalKey == slopKey)
		return true;

	return false;
}

function getOriginalDataValue(line) {
	return line.getAttribute("value");
}

function getOriginalDataKey(line) {
	return line.getAttribute("key");
}

function setOriginalData(line, key, value) {
	line.setAttribute("key", key);
	line.setAttribute("value", value);
}

function hasLineAutoStop(line) {
	var autostop = line.getAttribute("autostop");
	return autostop != null;
}

function setLineAutoStop(line) {
	line.setAttribute("autostop", "true");
}

function resetLineAutoStop(line) {
	line.removeAttribute("autostop");
}

// ----------------------------------------------------------------------
//////////////////////////////
// 	Changing which buttons are displayed
//////////////////////////////
//		showWelcomePageButtons
function showWelcomePageButtons() {
	var newButton = document.getElementById("new");
	var recordButton = document.getElementById("record");

	var stepButton = document.getElementById("step");
	var runButton = document.getElementById("run");
	var stopButton = document.getElementById("stop");

	var saveButton = document.getElementById("save");
	var homeButton = document.getElementById("home");

	newButton.hidden = false;
	recordButton.hidden = false;

	stepButton.hidden = true;
	runButton.hidden = true;
	stopButton.hidden = true;

	saveButton.hidden = true;
	homeButton.hidden = false;

	var procedureTitle = document.getElementById("procedureTitle");
	procedureTitle.hidden = true;
	var recordSep = document.getElementById("recordSeparator");
	//var iterateSep = document.getElementById("iterateSeparator");
	var stepSep = document.getElementById("stepSeparator");
	recordSep.hidden = true;
	//iterateSep.hidden = true;
	stepSep.hidden = true;
}

function showEditModeButtons() {
	var newButton = document.getElementById("new");
	var recordButton = document.getElementById("record");

	var stepButton = document.getElementById("step");
	var runButton = document.getElementById("run");
	var stopButton = document.getElementById("stop");

	var saveButton = document.getElementById("save");
	var homeButton = document.getElementById("home");


	newButton.hidden = false;
	recordButton.hidden = false;

	stepButton.hidden = false;
	runButton.hidden = false;
	stopButton.hidden = false;

	saveButton.hidden = false;

	var procedureTitle = document.getElementById("procedureTitle");
	var recordSep = document.getElementById("recordSeparator");
	var stepSep = document.getElementById("stepSeparator");
	procedureTitle.hidden = false;
	recordSep.hidden = false;
	stepSep.hidden = false;
}

//////////////////////////////
//		startRunning
function startRunning() {
	var newButton = document.getElementById("new");
	var recordButton = document.getElementById("record");

	var stepButton = document.getElementById("step");
	var runButton = document.getElementById("run");
	var stopButton = document.getElementById("stop");

	var saveButton = document.getElementById("save");
	var homeButton = document.getElementById("home");

	newButton.disabled = true;
	recordButton.disabled = true;

	stepButton.disabled = true;
	runButton.disabled = true;
	stopButton.disabled = false;

	saveButton.disabled = true;
	homeButton.disabled = true;
}

// This resets the UI to display the right buttons after Stop was pressed
//////////////////////////////
//		stopRunning
function stopRunning() {
	var newButton = document.getElementById("new");
	var recordButton = document.getElementById("record");

	var stepButton = document.getElementById("step");
	var runButton = document.getElementById("run");
	var stopButton = document.getElementById("stop");

	var saveButton = document.getElementById("save");
	var homeButton = document.getElementById("home");

	newButton.disabled = false;
	recordButton.disabled = false;

	stepButton.disabled = false;
	runButton.disabled = false;
	stopButton.disabled = true;

	saveButton.disabled = false;
	homeButton.disabled = false;
}

////////////////////////////////////////
//		Sidebar Button Handlers
////////////////////////////////////////
// Wait for the DOM to load before attaching event listeners
document.addEventListener('DOMContentLoaded', () => {
	document.getElementById('new').addEventListener('click', onNew);
	document.getElementById('record').addEventListener('click', onRecord);

	document.getElementById('step').addEventListener('click', onStep);
	// 'run' ID is used by a menu button, not the main sidePanel button
	document.getElementById('run').addEventListener('click', onRun);
	document.getElementById('stop').addEventListener('click', onStop);

	document.getElementById('save').addEventListener('click', onSave);
	document.getElementById('home').addEventListener('click', onHome);
})



/////////////////////////////////////////////////
//		Utilities
/////////////////////////////////////////////////
function logCoscripterEvent(eventDescription) {
	return;
}

function localP() {
	return true
}

function localScratchSpacesP() {
	return false;	// for bulk data entry, it is best to share scripts but use local scratchspaces.  
}

function contextP() {
	return false
}

function getSpreadsheetP() {
	return false;
}

function recordDialogsP() {
	return false
}

function subroutineP() {
	return false

}


// called when New button is clicked in sidebar, or when a script is loaded into the sidebar
function registerToReceiveRecordedCommands() {
	//debug("registerToReceiveRecordedCommands: subscribing")
	if (!contextP()) {
		//filterPassword().addListener(receiveRecordedCommand);

		// YOU MAY MANUALLY ADD FILTERS AFTER THE PASSWORD FILTER HERE...  
		// YOU CAN ALSO CREATE THEM GLOBALLY USING THE APPROACH USED IN THE PASSWORD FILTER OR COMMAND GENERATOR

		/*
		filterPassword().addListener(generateWindowSlop().handleCommand);
		generateWindowSlop().addListener(receiveRecordedCommand);
		*/
	}
}

function unRegisterToReceiveRecordedCommands() {
	//debug("unRegisterToReceiveRecordedCommands: unsubscribing")
	if (!contextP()) {
		//filterPassword().removeListener(receiveRecordedCommand);
	}
}


////////////////////////////////////////
//		Main Coscripter Windows
////////////////////////////////////////
function getSidebarBrowser() {
	//return getMainChromeWindow().document.getElementById("sidebar")
	return window.top.document.getElementById("sidebar")
}

function getSidePanelWindow() {
	return Utils.getSidePanelWindow(window);
}

function getProcedureInteractor() {
	return Utils.getProcedureInteractor(window);
}

function getProcedureInteractorBrowser() {
	return Utils.getProcedureInteractorBrowser(window);
}

function getProcedureInteractorBody() {
	return Utils.getProcedureInteractorBody(window);
}

function getSavePanel() {
	return Utils.getSavePanel(window);
}

function getProcedureTitleTextBox() {
	return Utils.getProcedureTitleTextBox(window);
}

function getProcedurePrivateButton() {
	return Utils.getProcedurePrivateButton(window);
}

function getWelcomePage() {
	var localWelcomePage = Utils.getLocalWelcomePage(window);
	return localWelcomePage
}

function getMainChromeWindow() {
	return Utils.getMainChromeWindow(window);
}


function getCurrentContentBrowser() {
	return window.top.document.getElementById("content").selectedBrowser;
}

function getCurrentContentWindow() {
	return window.top.document.getElementById("content").selectedBrowser.contentWindow;
}

function getToWikiButton() {
	return Utils.getToWikiButton(window);
}

function getParserComponent() {
	return parser
}

function getCoscripterConceptLearner() {
	return conceptLearner
}

var Preferences = { DO_CONSOLE_DEBUGGING: false }
function debug(msg) { if (Preferences.DO_CONSOLE_DEBUGGING) console.log("Coscripter: " + msg) }

console.log("finished loading sidePanel.js")
