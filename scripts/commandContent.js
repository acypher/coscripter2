// This file is a contentScript
// the last line of this file is 
// var commands = new CoscripterCommand();


// CoscripterCommand.prototype.getClickLoc = function(theEvent, utils){
//	var boundingRect = theEvent.target.getBoundingClientRect()
// is an example where we: 
// need full event
// 
// Therefore, it has to stay in contentScript.
// BUT where are all the methods coming from?
// do they get passed in the message to sidePanel?
//
///////////////////////////////////////
//
// ACTIONS
//				CoscripterCommand.prototype.ACTIONS
// TARGETAREATYPE
// Command Object
//	findTarget
//	canExecute
//
// =========== GOTO ==================
//					goforward, reload, toggle
// ======= ExpandCollapse ============
// ============== CREATE TAB ===============
// =========== REPEAT ====================
// =========== IF ====================
// =========== CLIP ==================
// =========== ENTER =================
// =========== PUT =================
// =========== INCREMENT =================
// =========== CLICK =================
//	CoscripterCommand.prototype.ClickCommand
// =========== MOUSEOVER =================
//					switch, close tab
// =========== SELECT ================
// =========== Turn ==================
// =========== Open ==================
// =========== Pause =================
// =========== Comment ===============
// =========== You Command============
// =========== COPY ==================
// =========== PASTE =================
//					begin extraction, end extraction
// =========== Extract ==================
// =========== FIND ==================
// =========== Unexecutable  Command==
//
// =========== TargetSpec ============
// =========== TableTargetSpec =======
//					CellReference
// =========== DojoWidgetTargetSpec =======
//
// =========== VariableValue =========
// VariableValue getValue()
//
///////////////////////////////////////


function CoscripterCommand() {
	// nothing to do for this object
	return this;
}


// ********************************************************************
// **************** Inheritance Convenience Methods *******************
// ********************************************************************

/** Inheritance convenience class adopted under BSD license from:
 * 		http://www.kevlindev.com/tutorials/javascript/inheritance/index.htm
 *		http://www.kevlindev.com/license.txt 
 * Example of Use:
 * 		JSInheritance.extend(MouseEvent, Event);
 * 		MouseEvent.superClass.funcName.call(this[, params]);
 * 		MouseEvent.baseConstructor.call(this[, params]);
 * @param subClass
 * @param baseClass
 */
JSInheritance = {};
JSInheritance.extend = function (subClass, baseClass) {
	function inheritance() { }
	inheritance.prototype = baseClass.prototype;

	subClass.prototype = new inheritance();
	subClass.prototype.constructor = subClass;
	subClass.baseConstructor = baseClass;
	subClass.superClass = baseClass.prototype;
}

// ====================================================================
// End Inheritance convenience methods
// ====================================================================


// ACTIONS
CoscripterCommand.prototype.ACTIONS = {
	ASSERT: 'verify',
	NEGATION: 'negate',
	CLICK: 'click',
	MOUSEOVER: 'mouseover',
	CLIP: 'clip',
	COPY: 'copy',
	ENTER: 'enter',
	PUT: 'put',
	INCREMENT: 'increment',
	APPEND: 'append',
	OPEN: 'open',
	GOTO: 'go to',
	GOFORWARD: 'go forward',
	SWITCH: 'switch',
	CREATE: 'create',
	RELOAD: 'reload',
	EXPANDCOLLAPSE: 'expandcollapse',
	TOGGLE: 'toggle',
	CLOSE: 'close',
	PASTE: 'paste',
	PAUSE: 'pause',
	SELECT: 'select',
	TURN: 'turn',
	WAIT: 'wait',
	YOU: 'you',
	BEGIN_EXTRACTION: 'begin extraction',
	END_EXTRACTION: 'end extraction',
	EXTRACT: 'extract',
	UNEXECUTABLE: 'unexecutable',
	FIND: 'find',
	REPEAT: 'repeat',
	IF: 'if',
	ELSE: 'else'
};

// TARGETAREATYPE
CoscripterCommand.prototype.TARGETAREATYPE = {
	WEBPAGE: "webpage",
	TABLE: "table",
	SCRATCHTABLE: "scratchtable",
	TEXTBOX: "textbox",
	TEXT: "text",
	XPATH: "xpath"
}

// Command Specific Error Msg
CoscripterCommand.prototype.ERRORMSG = {
	TARGET_VAL_NOTFOUND: 'target value not found',
	TARGET_NOT_FOUND: 'target not found'
};



// ====================================================================
// Command Object
// ====================================================================

CoscripterCommand.prototype.Command = function (slop, execEnv) {
	this.execEnv = execEnv;

	// NEW I need a windowSpec in commands
	this.windowSpec = null

	this.coScripterChromeWindow = null;	// So we know what window to use to execute this command. Set by previewCurrentStep in command-processor. So far, only used by goto.
	this.type = null;	//e.g. CLICK, ENTER, GOTO, REPEAT

	this.originalEvent = null;
	this.slop = slop;
	this.string = null;	// for commands with a text argument, such as * enter "Janet" into the "First Name" textbox
	this.targetSpec = null;
	// this.targetElement should only be used by the ExecutionEngine for the targetElement that is going to be used when executing this command
	// Previewer and any other uses should call findTarget directly and not store the result in this.targetElement
	// There have been problems in execution when stale values are stored as the targetElement
	this.targetElement = null;

	this.indent = -1;	// 0 is comment.  'indent' is the number of *s
	this.lineNumber = -1;

	this.totalLines = -1;	// used by bubble help

	this.errorMsg = null; // JM: HACK to get correct error msg
	this.hidePasswordValue = false; // TL: HACK to generate correct slop for "enter your password" commands
	return this;
}

CoscripterCommand.prototype.Command.prototype = {
	// the action to be performed, also used as the command type
	// ENTER, GOTO, SELECT, CLICK
	getAction: function () {
		return this.type;
	},

	// return the original event generated by our listener framework (if available)
	getOriginalEvent: function () {
		return this.originalEvent;
	},

	// will only work if the original event is available
	getTarget: function () {
		throw "generic command.getTarget called. (AC) wants to get rid of this method"
		if (this.originalEvent) {
			return this.originalEvent.target;
		}
		return null;
	},

	// if present: 1st, 2nd, 3rd ...
	getOrdinal: function () {
		if (this.targetSpec) {
			return this.targetSpec.getOrdinal()
		}
		return null;
	},

	getDisambiguator: function () {
		if (this.targetSpec) {
			return this.targetSpec.getDisambiguator()
		}
		return null;
	},

	// the type of the target element: link, button, textbox, ...
	getTargetType: function () {
		if (this.targetSpec) {
			return this.targetSpec.getTargetType();
		}
		return null;
	},

	getErrorMsg: function () {
		return this.errorMsg;
	},

	hasTargetSpec: function () {
		return (this.targetSpec != null);
	},

	hasTargetDisambiguator: function () {
		return (this.targetSpec != null && this.targetSpec.getDisambiguator() != null);
	},

	hasTargetLabel: function () {
		return (this.targetSpec != null && this.targetSpec.getTargetLabel() != null);
	},

	// the label of the target (e.g. the "Do somthing" button)
	// All commands -- other than Copy and Paste of TableTargets -- have a VariableValue object as their targetSpec 
	getTargetLabel: function (useRegExp) {
		if (this.targetSpec && this.targetSpec.targetLabel) {
			return this.targetSpec.targetLabel.getValue(useRegExp);
		}
		return null;
	},

	// the textvalue to enter in a search box or to select from a listbox
	getTextvalue: function () {
		// TODO: raise error if needed variables are unset
		// TODO: see if VariableValue.getValue() can be used instead of this
		return this.string.getValue();
	},

	// the original slop
	getSlop: function () {
		return this.slop;
	},

	toSlop: function (database) {
		return "toSlop called on abstract command";
	},

	// the original slop
	toString: function () {
		return this.slop;
	},

	// When recording a new command, check if a literal matches a database entry or an entry in the first row of the scratchtable
	variabilize: function (database) {
		// don't do anything by default
	},

	// Whether this command needs variable values to be filled in
	needsVars: function () {
		return false;
	},

	fillInVars: function (database) {
		// don't do anything
	},

	// Whether this command has the requisite variables present in the personal database or scratchspace
	hasNeededVars: function () {
		return true;
	},

	preview: function (options) {
		/* Possible options to be set in the hash:
		   options = { 'color' : 'red', 'overlaytext' : 'displayme' }
		   options can also be null if you don't need to override anything
		*/
		this.clearPreview();
		this.previewConfig = this.execEnv.preview(this, options);
	},

	/////////////////
	//	canExecute
	/////////////////
	canExecute: function () {
		// dump('Command.canExecute: ' + this.getSlop() + '\n')
		var hasNeededTargets = (!this.hasTargetSpec() || this.findTarget() != null);
		var hasNeededVars = this.hasNeededVars();

		return (hasNeededTargets && hasNeededVars);
	},

	/////////////////
	//	findTarget
	/////////////////
	findTarget: function () {
		if (!this.hasTargetSpec()) throw "findTarget called on a command that has no targetSpec. Use command.hasTargetSpec() first"
		var targetElement = this.execEnv.findTarget(this)
		this.targetElement = targetElement;
		return targetElement;
	},

	execute: function (thenDoThis, options) {
		/* The options hashmap may contain parameters that affect execution
		// Available known parameters:
		// color : the color of the execution animation
		*/
		//dump('Command.execute called on the generic Command Object\n')
		throw "Command.execute called on the generic Command Object";
	},

	getVarNames: function () {
		// TL: this should probably be implemented on each subclass of Command
		var varNames = [];
		if (this.string && this.string.needsVars()) {
			varNames.push(this.string.dbkey);
		}
		if (this.targetSpec != null && this.targetSpec.needsVars() && this.targetSpec.targetLabel) {
			varNames.push(this.targetSpec.targetLabel.dbkey);
		}
		if (this.url != null && this.url.needsVars() && this.url.dbkey) {
			varNames.push(this.url.dbkey);
		}
		return varNames;
	},

	clearPreview: function () {
		if (null != this.previewConfig) {
			this.execEnv.clearPreview(this.previewConfig);
		}
		this.previewConfig = null;
	},

	// Accessors for the indentation level of this command
	setIndent: function (indent) {
		this.indent = indent;
	},

	getIndent: function () {
		return this.indent;
	},

	setLineNumber: function (nr) {
		this.lineNumber = nr;
		// TL: Setting it for the nested command as well because it's required to make bubble help work for YOU commands
		if (this.nestedCommand) {
			this.nestedCommand.lineNumber = nr;
		}
	},

	getLineNumber: function () {
		return this.lineNumber;
	},

	setTotalLines: function (lines) {
		this.totalLines = lines;
		// TL: Setting it for the nested command as well because it's required to make bubble help work for YOU commands
		if (this.nestedCommand) {
			this.nestedCommand.totalLines = lines;
		}
	},

	getTotalLines: function () {
		return this.totalLines;
	},

	// Whether to do autowait before this command or not
	// If autoWait is true, it means that the command has a targetSpec, and you may need to wait for the target to come into existence
	// Note that some commands have a targetSpec, but you can always tell instantly whether the target exists, such as "go to tab #2"
	autoWait: function () {
		return false;
	}

}	// end of Command


// ===================================
// =========== GOTO ==================
// ===================================
// go to "google.com"
// go to "http://www.google.com"
// go to your "search engine"
//
// go to window 2 -- this syntax refers to windows/tabs in the order in which they are encountered by the script. 
//					So "window 1" is always the initial window. window/tab are interchangeable and mean the same thing.
// go to window # 2 -- the browser windows in z-order starting with the frontmost
// go to tab # 2 -- the tabs in the current browser window, numbered from left to right
// go to the "Faces" window -- the window title. window/tab are interchangeable and mean the same thing.
// go to the window that contains "Amazon"
CoscripterCommand.prototype.createGotoFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.GotoCommand(slop, execEnv);
}

// Called by command-processor's receiveRecordedCommand to create an initial "go to" in a newly recorded script
CoscripterCommand.prototype.createGotoFromParams = function (originalEvent, location) {
	var gotoCmd = new CoscripterCommand.prototype.GotoCommand();

	gotoCmd.originalEvent = originalEvent;
	gotoCmd.url = new CoscripterCommand.prototype.VariableValue(location);

	// this must be done explicitly for every command created from params
	gotoCmd.execEnv = execEnv;

	return gotoCmd;
}

CoscripterCommand.prototype.GotoCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.GotoCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.GOTO;

	// either url or targetSpec is null
	this.url = null;
	this.targetSpec = null;

	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.GotoCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.GotoCommand.prototype.hasTargetSpec = function () {
	// There are two types of goTo commands:go to a url, or go to a window or tab.
	// either url or targetSpec is null.  In fact, the targetSpec might get filled in with  null target, 
	//so hasTargetSpec checks whether the url is filled in to determine which type of goTo this is.
	return (this.url ? false : true)
}

CoscripterCommand.prototype.GotoCommand.prototype.toString = function () {
	return this.toSlop();
}

CoscripterCommand.prototype.GotoCommand.prototype.toSlop = function () {
	if (!this.hasTargetSpec()) return this.getAction() + " " + this.url.toSlop();	// TEMPORARY: in this case, it works
	else return this.getAction() + " " + this.targetSpec.toSlop()
}

CoscripterCommand.prototype.GotoCommand.prototype.variabilize = function (database) {
	if (!this.hasTargetSpec()) this.url.variabilize(database);
	else this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.GotoCommand.prototype.needsVars = function () {
	if (!this.hasTargetSpec()) return this.url.needsVars();
	else return this.targetSpec.needsVars();
}

CoscripterCommand.prototype.GotoCommand.prototype.fillInVars = function (database) {
	if (!this.hasTargetSpec()) this.url.fillInVars(database);
	else this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.GotoCommand.prototype.hasNeededVars = function () {
	if (!this.hasTargetSpec()) return this.url.hasNeededVars();
	else return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.GotoCommand.prototype.preview = function (options) {
	this.clearPreview();
	// Don't show a preview for either goto url or goto window
}

/* examples:
// go to window 2 -- this syntax refers to windows/tabs in the order in which they are encountered by the script. 
//					So "window 1" is always the initial window. window/tab are interchangeable and mean the same thing.
// go to window # 2 -- the browser windows in z-order starting with the frontmost
// go to tab # 2 -- the tabs in the current browser window, numbered from left to right
// go to the "Faces" window -- the window title. window/tab are interchangeable and mean the same thing.
// go to the window that contains "Amazon"
*/
CoscripterCommand.prototype.GotoCommand.prototype.findTarget = function () {
	if (!this.targetSpec) throw "GotoCommand's findTarget called, but the command has no targetSpec. Use command.hasTargetSpec() before calling findTarget"

	var targetElement = this.execEnv.findWindow(this.targetSpec)
	return targetElement;
}

CoscripterCommand.prototype.GotoCommand.prototype.execute = function (thenDoThis, options) {
	if (!this.hasTargetSpec()) {
		var loc = this.getLocation();
		var coScripterChromeWindow = this.coScripterChromeWindow
		this.execEnv.Goto(this.location2URL(loc), coScripterChromeWindow, thenDoThis, options);
	}
	else this.execEnv.GoToWindow(this.targetElement, thenDoThis, options);
}

CoscripterCommand.prototype.GotoCommand.prototype.location2URL = function (locStr) {
	var urlStart = /^([a-zA-Z]+)\:/;
	if (!urlStart.test(locStr)) {
		if (/ /.test(locStr)) {
			/* TL: I don't know if anyone else needs this, but I do.
			   When I type a string into my location bar, it defaults to a google search on that string.
			   However, Coscripter records only my search terms and not the google search url
			*/
			locStr = 'http://www.google.com/search?q=' +
				encodeURIComponent(locStr);
		} else {
			locStr = "http://" + locStr;
		}
	}
	return locStr;
}

CoscripterCommand.prototype.GotoCommand.prototype.getLocation = function () {
	return this.url.getValue();
}

// TL: warning, this might not actually set the location: 
//if a variable is being used, that could override this setting
CoscripterCommand.prototype.GotoCommand.prototype.setLocation = function (loc) {
	this.url = new CoscripterCommand.prototype.VariableValue(loc);
}

CoscripterCommand.prototype.GotoCommand.prototype.autoWait = function () {
	return false;
}


// ==============================================
// =========== GO FORWARD/BACKWARD ==============
// ==============================================
CoscripterCommand.prototype.createGoforwardFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.GoforwardCommand(slop, execEnv);
}

CoscripterCommand.prototype.createGoforwardFromParams = function (originalEvent, direction) {
	var gofwdCmd = new CoscripterCommand.prototype.GoforwardCommand();

	gofwdCmd.direction = direction;
	gofwdCmd.originalEvent = originalEvent;

	// this must be done explicitly for every command created from params
	gofwdCmd.execEnv = execEnv;

	return gofwdCmd;
}

CoscripterCommand.prototype.GoforwardCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.GoforwardCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.GOFORWARD;
	this.direction = this.FORWARD;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.GoforwardCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.GoforwardCommand.prototype.FORWARD = 'forward'
CoscripterCommand.prototype.GoforwardCommand.prototype.BACK = 'back'

CoscripterCommand.prototype.GoforwardCommand.prototype.hasTargetSpec = function () {
	return false;
}

CoscripterCommand.prototype.GoforwardCommand.prototype.toString = function () {
	return this.direction == this.FORWARD ? this.getAction() : "go back";
}

// TEMPORARY: in this case, it works
CoscripterCommand.prototype.GoforwardCommand.prototype.toSlop = function () {
	return this.toString();
}

CoscripterCommand.prototype.GoforwardCommand.prototype.variabilize = function (database) {
	return;
}

CoscripterCommand.prototype.GoforwardCommand.prototype.needsVars = function () {
	return false;
}

CoscripterCommand.prototype.GoforwardCommand.prototype.fillInVars = function (database) {
	return;
}

CoscripterCommand.prototype.GoforwardCommand.prototype.hasNeededVars = function () {
	return true;
}

CoscripterCommand.prototype.GoforwardCommand.prototype.preview = function (options) {
}

CoscripterCommand.prototype.GoforwardCommand.prototype.canExecute = function () {
	var browser = this.execEnv.getCurrentBrowser();
	var chromeWindow = this.Utils.getChromeWindowForNode(browser);
	if (this.direction == this.FORWARD) {
		return chromeWindow.getWebNavigation().canGoForward
	} else {
		return chromeWindow.getWebNavigation().canGoBack
	}
}

CoscripterCommand.prototype.GoforwardCommand.prototype.execute = function (thenDoThis, options) {
	var browser = this.execEnv.getCurrentBrowser();
	var utils = this.utils;
	var chromeWindow = utils.getChromeWindowForNode(browser);
	if (this.direction == this.FORWARD) {
		chromeWindow.getWebNavigation().goForward()
	} else {
		//go back
		chromeWindow.getWebNavigation().goBack()
	}
	utils.betterThenDoThis(chromeWindow, thenDoThis);
}

CoscripterCommand.prototype.GoforwardCommand.prototype.setDirection = function (direction) {
	this.direction = direction;
}

CoscripterCommand.prototype.GoforwardCommand.prototype.autoWait = function () {
	return false;
}


// ==================================
// =========== RELOAD  ==============
// ==================================
CoscripterCommand.prototype.createReloadFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.ReloadCommand(slop, execEnv);
}

CoscripterCommand.prototype.createReloadFromParams = function (originalEvent) {
	var reloadCmd = new CoscripterCommand.prototype.ReloadCommand();

	reloadCmd.originalEvent = originalEvent;

	// this must be done explicitly for every command created from params
	reloadCmd.execEnv = execEnv;

	return reloadCmd;
}

CoscripterCommand.prototype.ReloadCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.ReloadCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.RELOAD;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.ReloadCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.ReloadCommand.prototype.hasTargetSpec = function () {
	return false;
}

CoscripterCommand.prototype.ReloadCommand.prototype.toString = function () {
	return this.getAction();
}

// TEMPORARY: in this case, it works
CoscripterCommand.prototype.ReloadCommand.prototype.toSlop = function () {
	return this.toString();
}

CoscripterCommand.prototype.ReloadCommand.prototype.variabilize = function (database) {
	return;
}

CoscripterCommand.prototype.ReloadCommand.prototype.needsVars = function () {
	return false;
}

CoscripterCommand.prototype.ReloadCommand.prototype.fillInVars = function (database) {
	return;
}

CoscripterCommand.prototype.ReloadCommand.prototype.hasNeededVars = function () {
	return true;
}

CoscripterCommand.prototype.ReloadCommand.prototype.preview = function (options) {
}

CoscripterCommand.prototype.ReloadCommand.prototype.canExecute = function () {
	// dump('ReloadCommand.canExecute\n')
	return true;
}

CoscripterCommand.prototype.ReloadCommand.prototype.execute = function (thenDoThis, options) {
	var browser = this.execEnv.getCurrentBrowser();
	var utils = this.utils;
	var chromeWindow = utils.getChromeWindowForNode(browser);
	browser.reload();
	utils.betterThenDoThis(chromeWindow, thenDoThis);
}

CoscripterCommand.prototype.ReloadCommand.prototype.autoWait = function () {
	return false;
}


//===================================
//=========== Toggle ================
//===================================
CoscripterCommand.prototype.createToggleFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.ToggleCommand(slop, execEnv);
}

CoscripterCommand.prototype.createToggleFromParams = function (originalEvent, label, type) {
	var toggleCmd = new CoscripterCommand.prototype.ToggleCommand();

	toggleCmd.originalEvent = originalEvent;
	toggleCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
	toggleCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
	toggleCmd.targetSpec.targetType = type;

	// this must be done explicitly for every command created from params
	toggleCmd.execEnv = execEnv;

	return toggleCmd;
}

CoscripterCommand.prototype.ToggleCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.ToggleCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.TOGGLE;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.ToggleCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.ToggleCommand.prototype.toString = function () {
	return "find target '" + this.targetSpec.toString() + "' and toggle it ";
}

CoscripterCommand.prototype.ToggleCommand.prototype.toSlop = function () {
	return "toggle the " + this.targetSpec.toSlop();
}

CoscripterCommand.prototype.ToggleCommand.prototype.variabilize = function (database) {
	this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.ToggleCommand.prototype.needsVars = function () {
	return this.targetSpec.needsVars();
}

CoscripterCommand.prototype.ToggleCommand.prototype.fillInVars = function (database) {
	this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.ToggleCommand.prototype.hasNeededVars = function () {
	return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.ToggleCommand.prototype.execute = function (thenDoThis, options) {
	throw "toggleCommand.execute has not been implemented"
	// this.execEnv.Toggle(this.targetElement,thenDoThis, this.turnon, options); Need to figure out how to toggle
}

CoscripterCommand.prototype.ToggleCommand.prototype.autoWait = function () {
	return true;
}


//===================================
// ======= ExpandCollapse ============
//===================================
CoscripterCommand.prototype.createExpandCollapseFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.ExpandCollapseCommand(slop, execEnv);
}

CoscripterCommand.prototype.createExpandCollapseFromParams = function (originalEvent, label, type, expand) {

	var expandCollapseCmd = new CoscripterCommand.prototype.ExpandCollapseCommand();

	expandCollapseCmd.originalEvent = originalEvent;
	expandCollapseCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
	expandCollapseCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
	expandCollapseCmd.targetSpec.targetType = type;
	expandCollapseCmd.expand = expand;

	// this must be done explicitly for every command created from params
	expandCollapseCmd.execEnv = execEnv;

	return expandCollapseCmd;
}

CoscripterCommand.prototype.ExpandCollapseCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.ExpandCollapseCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.EXPANDCOLLAPSE;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.ExpandCollapseCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.ExpandCollapseCommand.prototype.toString = function () {
	return "find target '" + this.targetSpec.toString() + "' and expand/collapse it";
}

CoscripterCommand.prototype.ExpandCollapseCommand.prototype.toSlop = function () {
	return (this.turnon ? "expand" : "collapse") + " the " + this.targetSpec.toSlop();
}

CoscripterCommand.prototype.ExpandCollapseCommand.prototype.variabilize = function (database) {
	this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.ExpandCollapseCommand.prototype.needsVars = function () {
	return this.targetSpec.needsVars();
}

CoscripterCommand.prototype.ExpandCollapseCommand.prototype.fillInVars = function (database) {
	this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.ExpandCollapseCommand.prototype.hasNeededVars = function () {
	return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.ExpandCollapseCommand.prototype.execute = function (thenDoThis, options) {
	//dump('EXECUTE: expand/collapse ' + this.turnon + ' the ' + this.targetSpec.getTargetLabel() + '\n');
	this.execEnv.ExpandOrCollapse(this.targetElement, this.turnon, thenDoThis);
}

CoscripterCommand.prototype.ExpandCollapseCommand.prototype.autoWait = function () {
	return true;
}


// =========================================
// ============== CREATE TAB ===============
// =========================================
CoscripterCommand.prototype.createCreateFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.CreateCommand(slop, execEnv);
}

CoscripterCommand.prototype.createCreateFromParams = function (originalEvent, isTab) {
	var createCmd = new CoscripterCommand.prototype.CreateCommand();
	createCmd.isTab = true;

	// this must be done explicitly for every command created from params
	createCmd.execEnv = execEnv;

	return createCmd;
}

CoscripterCommand.prototype.CreateCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.CreateCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.CREATE;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.CreateCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.CreateCommand.prototype.hasTargetSpec = function () {
	return false;
}

CoscripterCommand.prototype.CreateCommand.prototype.toString = function () {
	return this.getAction() + " new " + (this.isTab ? "tab" : "window");
}

CoscripterCommand.prototype.CreateCommand.prototype.toSlop = function () {
	return this.toString();
}

CoscripterCommand.prototype.CreateCommand.prototype.variabilize = function (database) {
	return;
}

CoscripterCommand.prototype.CreateCommand.prototype.needsVars = function () {
	return false;
}

CoscripterCommand.prototype.CreateCommand.prototype.fillInVars = function (database) {
	return;
}

CoscripterCommand.prototype.CreateCommand.prototype.hasNeededVars = function () {
	return true;
}

CoscripterCommand.prototype.CreateCommand.prototype.preview = function (options) {
}

CoscripterCommand.prototype.CreateCommand.prototype.canExecute = function () {
	return true;
}

CoscripterCommand.prototype.CreateCommand.prototype.execute = function (thenDoThis, options) {
	//this.execEnv.Create(thenDoThis);
}

CoscripterCommand.prototype.CreateCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== REPEAT ====================
// ===================================
CoscripterCommand.prototype.RepeatCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.RepeatCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.REPEAT;
	this.firstIterationP = true;	// also set to true by advanceStep
	// true if Step or Run from a step above this one made this the current command
	// false if an iteration ended and a new iteration is about to start
	// defaults to true.  If the user clicks on this step in the editor, the value of firstIterationP isn't changed
	// Set by advanceStep in command-processor
	// advanceStep halts iteration after the final step in the final iteration
	this.currentScratchtableRowNumber = -1;	// The row in the scratchtable that is being used for the current iteration.
	// It is advanced when Step or Run executes this "repeat" command. 
	// It is set to the next selected (with a check mark) row in the scratchtable.
	this.terminatedP = false;	// set by Repeat command's execute method
	this.infiniteLoopP = false
	this.iterationVariable = null;	// optional. Can be a personal DB variable or a scratchtable cell. 
	// Used to make the iteration variable accessible, so its value can be viewed or modified.
	// If there is an iterationVariable, either dbKey or cellReference will be filled in
	this.dbKey = null;	// variableValue
	this.cellReference = null;	// scratchtable Reference 
	this.database = null	// get a pointer to the personal database from fillInVars. Used by this.dbKey.
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.RepeatCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.RepeatCommand.prototype.toString = function () {
	var withClause = ""
	if (this.dbKey) withClause = " with " + this.dbKey.toString()
	if (this.cellReference) withClause = " with " + this.cellReference.toString()
	return this.getAction() + withClause;
}

CoscripterCommand.prototype.RepeatCommand.prototype.toSlop = function () {
	return this.toString();
}

CoscripterCommand.prototype.RepeatCommand.prototype.variabilize = function (database) {
	// For a variableValue, takes this.literal and tries to find a database key that has it as a value; if so, sets this up as a variable.
	if (this.dbKey) this.dbKey.variabilize(database);
	if (this.cellReference) this.cellReference.variabilize(database);
}

CoscripterCommand.prototype.RepeatCommand.prototype.needsVars = function () {
	return ((this.dbKey && this.dbKey.needsVars()) || (this.cellReference && this.cellReference.needsVars()));
}

CoscripterCommand.prototype.RepeatCommand.prototype.fillInVars = function (database) {
	this.database = database	// get a pointer to the database for use in execute
	if (this.dbKey) this.dbKey.fillInVars(database);
	if (this.cellReference) this.cellReference.fillInVars(database);
}

CoscripterCommand.prototype.RepeatCommand.prototype.hasNeededVars = function () {
	return ((this.dbKey && this.dbKey.hasNeededVars()) || (this.cellReference && this.cellReference.hasNeededVars()) || (!this.dbKey && !this.cellReference));
}

CoscripterCommand.prototype.RepeatCommand.prototype.canExecute = function () {
	return this.hasNeededVars();
}

CoscripterCommand.prototype.RepeatCommand.prototype.evaluate = function () {
	debug("Called 'evaluate' for RepeatCommand")
	return true;
}

CoscripterCommand.prototype.RepeatCommand.prototype.execute = function (thenDoThis, options) {

	var executionEngine = this.execEnv
	var executionEnvironment = this.execEnv

	// set executionEngine.repeatStepData: currentScratchtableRowNumber, infiniteLoopP, terminatedP, and possibly firstIterationP 
	executionEngine.setInfiniteLoopP()
	if (!executionEngine.repeatStepData.infiniteLoopP) {
		var nextScratchtableRowNumber = this.getNextScratchtableRowNumber()	// determine which row of the scratchtable to use in this iteration
		if (nextScratchtableRowNumber) {
			executionEngine.repeatStepData.terminatedP = false
			executionEngine.updateScratchtableRowNumberReferences(nextScratchtableRowNumber)	// change the scratchtableRowNumber in every command inside this Repeat loop
			executionEngine.repeatStepData.currentScratchtableRowNumber = nextScratchtableRowNumber
			this.updateTheWithVariable(nextScratchtableRowNumber)
		} else {	// loop has terminated
			executionEngine.repeatStepData.terminatedP = true
		}
	}

	if (thenDoThis != null) {
		this.execEnv.callThenDoThis(thenDoThis)
	}
}

CoscripterCommand.prototype.RepeatCommand.prototype.getNextScratchtableRowNumber = function () {

	var executionEngine = this.execEnv
	var executionEnvironment = this.execEnv

	var currentScratchtableRowNumber = null	// these are scratchtable rows, not command lines
	if (executionEngine.repeatStepData.firstIterationP) {
		executionEngine.repeatStepData.firstIterationP = false
		executionEnvironment.defaultToSelectingAllScratchtableRows()	// if no rows have been explicitly selected by the user, the default is to iterate over all of the rows in the scratchtable
		currentScratchtableRowNumber = 0
	}
	else currentScratchtableRowNumber = executionEngine.repeatStepData.currentScratchtableRowNumber

	var nextScratchtableRowNumber = executionEnvironment.determineNextScratchtableRowNumber(currentScratchtableRowNumber)
	return nextScratchtableRowNumber
}

CoscripterCommand.prototype.RepeatCommand.prototype.updateTheWithVariable = function (newValue) {
	// update the WITH variable
	if (this.cellReference) {
		this.cellReference.setValue(newValue)
	}
	if (this.dbKey) {
		this.setPersonalDBValue(this.database, this.dbKey, newValue)
	}
}

CoscripterCommand.prototype.RepeatCommand.prototype.setPersonalDBValue = function (database, dbKey, value) {
	var keyName = dbKey.getValue()
	if (!keyName) return;
	database.changeEntry(keyName, value);
}

CoscripterCommand.prototype.RepeatCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== IF ====================
// ===================================
// Used for If, Wait, and Assert/Verify commands
CoscripterCommand.prototype.IfCommand = function (slop, execEnv) {
	// There are two kinds of If commands: existence test and comparison test.
	CoscripterCommand.prototype.IfCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.IF
	this.token = null;		//set by IfCommand in strict-parser
	this.result = null;		// IF command evaluates to true or false

	this.positive = true;	// If there is, or If there is not
	this.textCommandP = false;	// Is this an 'if there is (not) text "foo" ...' command?
	this.selectionP = false;	// Is this an 'if there is (not) a selection' command?
	this.targetSpec = null;

	this.matchType = null;	//matchType is null for existence tests.
	this.leftSide = null;	//variableValue
	this.rightSide = null;	//variableValue

	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.IfCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.IfCommand.prototype.getAction = function () {
	return this.token.str	//token is passed in to IfCommand by the parse() method. It is an object with 'type' and 'str' properties e.g. type='wait' and str='wait until' 
}

CoscripterCommand.prototype.IfCommand.prototype.getValue = function () {
	return this.result
}

CoscripterCommand.prototype.IfCommand.prototype.setValue = function (value) {
	this.result = value
}

CoscripterCommand.prototype.IfCommand.prototype.toSlop = function () {
	if (!this.matchType) {	// existence test
		if (this.selectionP) return this.getAction() + " there is " + (this.positive ? "a" : "no") + " " + "selection";
		else return this.getAction() + " there is " + (this.positive ? "a" : "no") + " " + this.targetSpec.toSlop();
	}
	else {					// comparison test
		return this.getAction() + " " + this.leftSide.toSlop() + " " + this.matchType + " " + this.rightSide.toSlop()
	}
}

CoscripterCommand.prototype.IfCommand.prototype.toString = function () {
	return this.toSlop()
}

CoscripterCommand.prototype.IfCommand.prototype.variabilize = function (database) {
	if (this.selectionP) return;
	if (!this.matchType) {	// existence test
		this.targetSpec.variabilize(database)
	}
	else {					// comparison test
		this.leftSide.variabilize(database)
		this.rightSide.variabilize(database)
	}
}

CoscripterCommand.prototype.IfCommand.prototype.needsVars = function () {
	if (this.selectionP) return false;
	if (!this.matchType) {	// existence test
		return this.targetSpec.needsVars();
	}
	else {					// comparison test
		return this.leftSide.needsVars() || this.rightSide.needsVars()
	}
}

CoscripterCommand.prototype.IfCommand.prototype.fillInVars = function (database) {
	if (this.selectionP) return;
	if (!this.matchType) {	// existence test
		this.targetSpec.fillInVars(database)
	}
	else {					// comparison test
		this.leftSide.fillInVars(database)
		this.rightSide.fillInVars(database)
	}
}

CoscripterCommand.prototype.IfCommand.prototype.hasNeededVars = function () {
	if (this.selectionP) return true;
	if (!this.matchType) {	// existence test
		return this.targetSpec.hasNeededVars();
	}
	else {					// comparison test
		return this.leftSide.hasNeededVars() || this.rightSide.hasNeededVars()
	}
}

CoscripterCommand.prototype.IfCommand.prototype.canExecute = function () {
	if (this.selectionP) return true;
	if (!this.matchType) {	// existence test
		return this.targetSpec.hasNeededVars();
	}
	else {					// comparison test
		return this.leftSide.hasNeededVars() && this.rightSide.hasNeededVars()
	}
}

// Return true or false depending on whether the condition holds
CoscripterCommand.prototype.IfCommand.prototype.evaluate = function () {
	var result = true
	var target = null

	if (this.selectionP) {
		target = this.execEnv.getSelection()
		var hasTarget = (target != "")
		result = this.positive ? hasTarget : !hasTarget
	} else if (!this.matchType) {	// existence test
		target = this.findTarget();
		var hasTarget = (target != null)
		// Is this an "if there is (not) text" command? If so, check the text, not just the target.
		if (this.textCommandP) {
			if (!hasTarget) result = false;	// a text command always evaluates to False if the target doesn't exist
			else {
				var commandText = this.string.getValue();	// this.getValue();
				var targetText = target.value ? target.value.toString() : ""
				result = this.positive ? (commandText == targetText) : (commandText != targetText)
			}
		} else {
			result = this.positive ? hasTarget : !hasTarget
		}
	}
	else {					// comparison test
		var leftValue = labeler.regexEscape(this.leftSide.getValue())
		var rightValue = labeler.regexEscape(this.rightSide.getValue())
		var comparisonValue = null	// Ignoring any NOT, the Boolean value of the comparison
		if (this.matchType == parser.ParserConstants.CONTAINS)
			comparisonValue = (leftValue.search(".*" + rightValue + ".*") != -1)
		else if (this.matchType == parser.ParserConstants.STARTSWITH)
			comparisonValue = (leftValue.search("^" + rightValue + ".*") != -1)
		else if (this.matchType == parser.ParserConstants.ENDSWITH)
			ccomparisonValue = (leftValue.search(".*" + rightValue + "$") != -1)
		else if (this.matchType == parser.ParserConstants.EQUALS)
			comparisonValue = (leftValue.search("^" + rightValue + "$") != -1)
		else if (this.matchType == parser.ParserConstants.EQUALSIGN)
			comparisonValue = (Number(leftValue) == Number(rightValue)) ? true : false;
		else if (this.matchType == parser.ParserConstants.GREATERTHANSIGN)
			comparisonValue = (Number(leftValue) > Number(rightValue)) ? true : false;
		else if (this.matchType == parser.ParserConstants.LESSTHANSIGN)
			comparisonValue = (Number(leftValue) < Number(rightValue)) ? true : false;
		result = this.positive ? comparisonValue : !comparisonValue
	}
	this.setValue(result)
	return result
}

CoscripterCommand.prototype.IfCommand.prototype.execute = function (thenDoThis, options) {
	// For an "if" command, commandExecutedCallback (which is thenDoThis) 
	//looks at this.result (which is set by IfCommand's evaluate method) to decide what to do.
	var utils = this.utils;
	var browser = null, chromeWindow = null;
	if (this.canExecute()) {
		this.evaluate()

		switch (this.getAction()) {
			case "if":
			case "assert":
			case "verify":
				if (thenDoThis != null) thenDoThis();
				return;
			case "wait until":
				if (this.getValue() == true) {
					if (thenDoThis != null) {
						browser = this.execEnv.getCurrentBrowser();
						chromeWindow = utils.getChromeWindowForNode(browser);
						// Added a pause because Jalal found cases where clicks in ISC (Integrated Solutions Console for WAS) 
						//didn't work immediately after waitUntil became true (AC)
						chromeWindow.setTimeout(thenDoThis, 1000);
					}
				} else {
					// Save off a pointer to the current "this" context, because inside the setTimeout callback, "this" will point to the
					// window and not to the WaitCommand.  Then we use "apply" to run the WaitCommand's execute function with the proper "this" context.
					var __this = this;
					browser = this.execEnv.getCurrentBrowser();
					chromeWindow = utils.getChromeWindowForNode(browser);
					chromeWindow.setTimeout(function () {
						CoscripterCommand.prototype.IfCommand.prototype.execute.apply(__this, [thenDoThis, options]);
					}, 100);
				}
				return;
		}
	}
	else throw "If command failure for " + this.toSlop();
}

CoscripterCommand.prototype.IfCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== ELSE ====================
// ===================================
CoscripterCommand.prototype.ElseCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.ElseCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.ELSE;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.ElseCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.ElseCommand.prototype.toString = function () {
	return "else";
}

CoscripterCommand.prototype.ElseCommand.prototype.toSlop = function () {
	return this.getAction();
}

CoscripterCommand.prototype.ElseCommand.prototype.needsVars = function () {
	return false;
}

CoscripterCommand.prototype.ElseCommand.prototype.hasNeededVars = function () {
	return true;
}

CoscripterCommand.prototype.ElseCommand.prototype.canExecute = function () {
	return true;
}

CoscripterCommand.prototype.ElseCommand.prototype.evaluate = function () {
	return true;
}

CoscripterCommand.prototype.ElseCommand.prototype.execute = function (thenDoThis, options) {
	if (thenDoThis != null) {
		this.execEnv.callThenDoThis(thenDoThis)
	}
}

CoscripterCommand.prototype.ElseCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== CLIP ==================
// ===================================
CoscripterCommand.prototype.createClipFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.ClipCommand(slop, execEnv);
}

// TL: currently only an xpath-based clip can be created
CoscripterCommand.prototype.createClipFromParams = function (originalEvent, target) {

	var clipCmd = new CoscripterCommand.prototype.ClipCommand();

	// this must be done explicitly for every command created from params
	clipCmd.execEnv = execEnv;

	// Populate the target spec with an xpath
	clipCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
	clipCmd.targetSpec.xpath = clipCmd.utils.getIdXPath(target);

	return clipCmd;
}

CoscripterCommand.prototype.ClipCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.ClipCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.CLIP;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.ClipCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.ClipCommand.prototype.hasTargetSpec = function () {
	return true;
}

CoscripterCommand.prototype.ClipCommand.prototype.toString = function () {
	return this.getAction() + " the " + this.targetSpec.toString();
}

// TEMPORARY: may not work
CoscripterCommand.prototype.ClipCommand.prototype.toSlop = function () {
	return this.toString();
}

CoscripterCommand.prototype.ClipCommand.prototype.needsVars = function () {
	return this.targetSpec.needsVars();
}

CoscripterCommand.prototype.ClipCommand.prototype.hasNeededVars = function () {
	return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.ClipCommand.prototype.preview = function (options) {
	this.clearPreview();
	this.previewConfig = this.execEnv.preview(this, options);
}

// Evaluate the clip region and return its innerHTML
CoscripterCommand.prototype.ClipCommand.prototype.evaluate = function () {
	dump('trying to find region:' + this.targetSpec.toString() + '\n');

	var target = this.findTarget();
	if (target != null) u.highlightThenDo(target, function () { })
	return target;
}

CoscripterCommand.prototype.ClipCommand.prototype.execute = function (thenDoThis, options) {
	dump("Setting system clipboard\n");
	var target = this.evaluate();
	this.Utils.copyHTMLToSystemClipboard(target);
	if (thenDoThis != null) {
		this.execEnv.callThenDoThis(thenDoThis)
	}
}

CoscripterCommand.prototype.ClipCommand.prototype.getLocation = function () {
	return this.loc.getValue();
}

CoscripterCommand.prototype.ClipCommand.prototype.autoWait = function () {
	return true;
}


// ===================================
// =========== ENTER =================
// ===================================
CoscripterCommand.prototype.createEnterFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.EnterCommand(slop, execEnv);
}

CoscripterCommand.prototype.createEnterFromParams = function (originalEvent, label, type, textToEnter, isPassword) {
	var enterCmd = new CoscripterCommand.prototype.EnterCommand();
	enterCmd.initializeCommandFromParams(originalEvent, label, type, textToEnter, isPassword);

	// this must be done explicitly for every command created from params
	enterCmd.execEnv = execEnv;
	return enterCmd;
}

CoscripterCommand.prototype.EnterCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.EnterCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.ENTER;
	// The isPassword variable indicates whether the target is a password field or not.  
	// It is not used in this file, but it is consulted by the FilterPassword filter to determine whether to hide the password during slop generation.
	this.isPassword = false;
	this.string = new CoscripterCommand.prototype.VariableValue("");
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.EnterCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.EnterCommand.prototype.initializeCommandFromParams = function (originalEvent, label, type, textToEnter, isPassword) {
	this.originalEvent = originalEvent;
	this.string = new CoscripterCommand.prototype.VariableValue(textToEnter);
	this.isPassword = isPassword;
	if (type == this.labeler.WEBTYPES.DOJOWIDGET) {
		var targetSpec = label	// kludge: the targetSpec was passed in using the 'label' parameter
		var targetLabel = new CoscripterCommand.prototype.VariableValue(targetSpec.targetLabel)
		this.targetSpec = targetSpec
		this.targetSpec.targetLabel = targetLabel
	} else {
		this.targetSpec = new CoscripterCommand.prototype.TargetSpec();
		this.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
		this.targetSpec.targetType = type;
	}
}

CoscripterCommand.prototype.EnterCommand.prototype.getValue = function () {
	return this.string.getValue();
}
CoscripterCommand.prototype.EnterCommand.prototype.setValue = function (value) {
	this.string = new CoscripterCommand.prototype.VariableValue(value);
}

CoscripterCommand.prototype.EnterCommand.prototype.toString = function () {
	return "find target '" + this.targetSpec.toString() + "' and enter '" + escape(this.string) + "'";
}

CoscripterCommand.prototype.EnterCommand.prototype.toSlop = function () {
	var t;
	// TL: the optional FilterPassword filter will set the hidePasswordValue flag to true if we are supposed to hide the password (HACK)
	if (this.hidePasswordValue) {
		t = "your password";
	} else {
		t = this.string.toSlop();
	}
	return this.getAction() + " " + t + " into the " + this.targetSpec.toSlop();
}

CoscripterCommand.prototype.EnterCommand.prototype.variabilize = function (database) {
	this.targetSpec.variabilize(database);
	this.string.variabilize(database);
}

CoscripterCommand.prototype.EnterCommand.prototype.needsVars = function () {
	return this.string.needsVars() || this.targetSpec.needsVars();
}

CoscripterCommand.prototype.EnterCommand.prototype.fillInVars = function (database) {
	this.targetSpec.fillInVars(database);
	this.string.fillInVars(database);
}

CoscripterCommand.prototype.EnterCommand.prototype.hasNeededVars = function () {
	return this.string.hasNeededVars() && this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.EnterCommand.prototype.preview = function (options) {
	if (null == options) options = {};
	this.clearPreview();

	options['overlaytext'] = this.getPreviewString();

	this.previewConfig = this.execEnv.preview(this, options);
}

CoscripterCommand.prototype.EnterCommand.prototype.execute = function (thenDoThis, options) {
	//this.targetElement = this.findTarget();
	var value = this.string.getValue();
	//dump('EXECUTE: enter ' + value + ' into ' + this.targetSpec.getTargetLabel() + '\n');
	this.execEnv.Enter(this.targetElement, value, thenDoThis, options);
}

CoscripterCommand.prototype.EnterCommand.prototype.getPreviewString = function () {
	/* needsVar?	hasVar?	isPass?	isSecret?	display
	// N			-		Y		-			****
	// N			-		N		-			text
	// Y			N		-		-			""
	// Y			Y		N		N			var
	// Y			Y		N		Y			****
	// Y			Y		Y		N			****
	// Y			Y		Y		Y			****
	//
	// TL: this table is not 100% implemented yet.  When needsVar=N and
	// isPass=Y, it still displays text instead of stars.  This is because
	// at this point in the code, we do not know anything about the target
	// yet, whether it is a password box or not.  That check does not
	// happen until commandExecutionEnvironment.preview gets called.
	//
	// So, effectively, isPassword is only set and consulted when slop is
	// being generated, not during playback.  This is a bug.
	*/
	var previewString = "";
	var stars = "********";
	if (this.string.needsVars()) {
		if (this.string.hasNeededVars()) {
			if (this.isPassword == true || this.string.isSecret()) {
				previewString = stars;
			} else {
				previewString = this.string.getValue();
			}
		} else {
			previewString = '';
		}
	} else {
		if (this.isPassword == true) {
			previewString = stars;
		} else {
			previewString = this.string.getValue();
		}
	}
	return previewString;
}

CoscripterCommand.prototype.EnterCommand.prototype.autoWait = function () {
	return true;
}


// ===================================
// =========== PUT =================
// ===================================
// Put a value into the Personal DB or a scratchtable
// * put "28" into your "age"
// * put "28" into the cell in column 2 of row 3 of the scratchtable
// * put the clipboard into your "age"
// * put the clipboard into the cell in column 2 of row 3 of the scratchtable
CoscripterCommand.prototype.createPutFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.PutCommand(slop, execEnv);
}

CoscripterCommand.prototype.createPutFromParams = function (originalEvent, label, type, textToPut, isPassword) {
	var putCmd = new CoscripterCommand.prototype.PutCommand();

	putCmd.initializeCommandFromParams(originalEvent, label, type, textToPut, isPassword);

	// this must be done explicitly for every command created from params
	putCmd.execEnv = execEnv;

	return putCmd;
}

CoscripterCommand.prototype.PutCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.PutCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.PUT;
	this.string = new CoscripterCommand.prototype.VariableValue("");
	this.clipboardP = false	// for * put the clipboard ... commands
	this.database = null	// get a pointer to the personal database from fillInVars
	// either dbKey or cellReference will be filled in
	this.dbKey = null;	// variableValue
	this.cellReference = null;	// scratchtable Reference 
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.PutCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.PutCommand.prototype.initializeCommandFromParams = function (originalEvent, label, type, textToPut, isPassword) {
	this.originalEvent = originalEvent;
	this.string = new CoscripterCommand.prototype.VariableValue(textToPut);
}

CoscripterCommand.prototype.PutCommand.prototype.getValue = function () {
	return this.string.getValue();
}
CoscripterCommand.prototype.PutCommand.prototype.setValue = function (value) {
	this.string = new CoscripterCommand.prototype.VariableValue(value);
}

CoscripterCommand.prototype.PutCommand.prototype.toString = function () {
	var theString = this.clipboardP ? "the clipboard" : escape(this.string)
	var targetSlop = ""
	if (this.dbKey) targetSlop = this.dbKey.toString()
	else if (this.cellReference) targetSlop = this.cellReference.toString()
	return "put '" + theString + "' into " + targetSlop;
}

CoscripterCommand.prototype.PutCommand.prototype.toSlop = function () {
	var theString = this.clipboardP ? "the clipboard" : this.string.toSlop()
	var targetSlop = ""
	if (this.dbKey) targetSlop = this.dbKey.toSlop();
	if (this.cellReference) targetSlop = this.cellReference.toSlop();
	return this.getAction() + " " + theString + " into " + targetSlop;
}

CoscripterCommand.prototype.PutCommand.prototype.variabilize = function (database) {
	if (this.dbKey) this.dbKey.variabilize(database);
	if (this.cellReference) this.cellReference.variabilize(database);
	if (!this.clipboardP) this.string.variabilize(database);
}

CoscripterCommand.prototype.PutCommand.prototype.needsVars = function () {
	var stringNeedsVars = this.clipboardP ? false : this.string.needsVars()
	return stringNeedsVars && ((this.dbKey && this.dbKey.needsVars()) || (this.cellReference && this.cellReference.needsVars()));
}

CoscripterCommand.prototype.PutCommand.prototype.fillInVars = function (database) {
	this.database = database	// get a pointer to the database for use in execute
	if (this.dbKey) this.dbKey.fillInVars(database);
	if (this.cellReference) this.cellReference.fillInVars(database);
	if (!this.clipboardP) this.string.fillInVars(database);
}

CoscripterCommand.prototype.PutCommand.prototype.hasNeededVars = function () {
	var stringHasNeededVars = this.clipboardP ? true : this.string.hasNeededVars()
	return stringHasNeededVars && ((this.dbKey && this.dbKey.hasNeededVars()) || (this.cellReference && this.cellReference.hasNeededVars()));
}

CoscripterCommand.prototype.PutCommand.prototype.preview = function (options) {
	this.clearPreview();
	this.previewConfig = this.execEnv.preview(this, options);
}

CoscripterCommand.prototype.PutCommand.prototype.canExecute = function () {
	// dump('GotoCommand.canExecute\n')
	return this.hasNeededVars();
}

CoscripterCommand.prototype.PutCommand.prototype.execute = function (thenDoThis, options) {
	var value = null
	if (this.clipboardP) {
		value = this.execEnv.getClipboardContents()
	} else {
		value = this.string.getValue();
	}
	if (this.cellReference) {
		this.cellReference.setValue(value)
	}
	if (this.dbKey) {
		this.setPersonalDBValue(this.database, this.dbKey, value)
	}
	if (thenDoThis != null) {
		this.execEnv.callThenDoThis(thenDoThis)
	}
}

CoscripterCommand.prototype.PutCommand.prototype.setPersonalDBValue = function (database, dbKey, value) {
	var keyName = dbKey.getValue()
	if (!keyName) return;
	database.changeEntry(keyName, value);
}

CoscripterCommand.prototype.PutCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== INCREMENT =================
// ===================================
// Increment/Decrement a variable in the Personal DB or a cell in the scratchtable
// * increment your "age" by 2
// * increment the cell in column 2 of row 3 of the scratchtable by your "age"
CoscripterCommand.prototype.IncrementCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.IncrementCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.INCREMENT;
	this.positiveP = true;	// false for Decrement command
	this.amount = new CoscripterCommand.prototype.VariableValue("");	// the value of the increment
	this.database = null	// get a pointer to the personal database from fillInVars
	// either dbKey or cellReference will be filled in
	this.dbKey = null;	// variableValue
	this.cellReference = null;	// scratchtable Reference 
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.IncrementCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.IncrementCommand.prototype.getAction = function () {
	return this.positiveP ? this.type : "Decrement"
}

CoscripterCommand.prototype.IncrementCommand.prototype.toString = function () {
	var targetSlop = ""
	if (this.dbKey) targetSlop = this.dbKey.toString()
	else if (this.cellReference) targetSlop = this.cellReference.toString()
	return "increment '" + targetSlop + "' by " + escape(this.amount);
}

CoscripterCommand.prototype.IncrementCommand.prototype.toSlop = function () {
	var targetSlop = ""
	if (this.dbKey) targetSlop = this.dbKey.toSlop();
	if (this.cellReference) targetSlop = this.cellReference.toSlop();
	return this.getAction() + " " + targetSlop + " by " + this.amount.toSlop();
}

CoscripterCommand.prototype.IncrementCommand.prototype.variabilize = function (database) {
	if (this.dbKey) this.dbKey.variabilize(database);
	if (this.cellReference) this.cellReference.variabilize(database);
	this.amount.variabilize(database);
}

CoscripterCommand.prototype.IncrementCommand.prototype.needsVars = function () {
	return this.amount.needsVars() && ((this.dbKey && this.dbKey.needsVars()) || (this.cellReference && this.cellReference.needsVars()));
}

CoscripterCommand.prototype.IncrementCommand.prototype.fillInVars = function (database) {
	this.database = database	// get a pointer to the database for use in execute
	if (this.dbKey) this.dbKey.fillInVars(database);
	if (this.cellReference) this.cellReference.fillInVars(database);
	this.amount.fillInVars(database);
}

CoscripterCommand.prototype.IncrementCommand.prototype.hasNeededVars = function () {
	return this.amount.hasNeededVars() && ((this.dbKey && this.dbKey.hasNeededVars()) || (this.cellReference && this.cellReference.hasNeededVars()));
}

CoscripterCommand.prototype.IncrementCommand.prototype.preview = function (options) {
	this.clearPreview();
	this.previewConfig = this.execEnv.preview(this, options);
}

CoscripterCommand.prototype.IncrementCommand.prototype.canExecute = function () {
	// dump('GotoCommand.canExecute\n')
	return this.hasNeededVars();
}

CoscripterCommand.prototype.IncrementCommand.prototype.execute = function (thenDoThis, options) {
	var amount = this.amount.getValue();
	if (!this.positiveP) amount = -1 * amount
	if (this.cellReference) {
		var currentValue = Number(this.cellReference.getValue())
		amount = Number(amount)
		if (isNaN(currentValue) || isNaN(amount)) throw new Exception('IncrementCommand given a non-number: ' + currentValue + " or " + amount);
		this.cellReference.setValue(currentValue + amount)
	}
	if (this.dbKey) {
		this.incrementPersonalDBValue(this.database, this.dbKey, amount)
	}
	if (thenDoThis != null) {
		this.execEnv.callThenDoThis(thenDoThis)
	}
}

CoscripterCommand.prototype.IncrementCommand.prototype.incrementPersonalDBValue = function (database, dbKey, amount) {
	var keyName = dbKey.getValue()
	if (!keyName) return;
	var keyValue = { key: keyName, value: "" }
	database.lookupAlgorithm3Entry(keyValue)
	var currentValue = Number(keyValue.value)
	amount = Number(amount)
	if (isNaN(currentValue) || isNaN(amount)) return;
	database.changeEntry(keyName, currentValue + amount);
}

CoscripterCommand.prototype.IncrementCommand.prototype.autoWait = function () {
	return false;
}

//====================================
//=========== Append =================
//====================================
CoscripterCommand.prototype.createAppendFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.AppendCommand(slop, execEnv);
}

CoscripterCommand.prototype.createAppendFromParams = function (originalEvent, label, type, textToEnter, isPassword, textBefore) {
	var appendCmd = new CoscripterCommand.prototype.AppendCommand();

	appendCmd.initializeCommandFromParams(originalEvent, label, type, textToEnter, isPassword);

	// this must be done explicitly for every command created from params
	appendCmd.execEnv = execEnv;

	return appendCmd;
}

CoscripterCommand.prototype.AppendCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.AppendCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.APPEND;
	// This variable indicates whether the target is a password field or not.
	// It is not used in this file, but it is consulted by the
	// FilterPassword filter to determine whether to hide the password during slop generation.
	this.isPassword = false;
	this.string = new CoscripterCommand.prototype.VariableValue("");
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.AppendCommand, CoscripterCommand.prototype.EnterCommand);

CoscripterCommand.prototype.AppendCommand.prototype.toString = function () {
	return "find target '" + this.targetSpec.toString() + "' and append '" + escape(this.string) + "'";
}

CoscripterCommand.prototype.AppendCommand.prototype.toSlop = function () {
	var t;
	// TL: the optional FilterPassword filter will set the
	// hidePasswordValue flag to true if we are supposed to hide the
	// password (HACK)
	if (this.hidePasswordValue) {
		t = "your password";
	} else {
		t = this.string.toSlop();
	}
	return this.getAction() + " " + t + " to the " + this.targetSpec.toSlop();
}

CoscripterCommand.prototype.AppendCommand.prototype.execute = function (thenDoThis, options) {
	//this.targetElement = this.findTarget();
	var oldValue = this.targetElement.value;
	var newValue = oldValue + this.string.getValue(); // Space in between? Prob not?
	//dump('EXECUTE: append ' + value + ' into ' + this.targetSpec.getTargetLabel() + '\n');
	this.execEnv.Enter(this.targetElement, newValue, thenDoThis, options);
}

CoscripterCommand.prototype.AppendCommand.prototype.getPreviewString = function () {
	// CD 10/1/2009 Should AppendCommand actually support passwords? 
	//    like append your password to the foo textbox??? not really eh?
	/* needsVar?	hasVar?	isPass?	isSecret?	display
	// N			-		Y		-			****
	// N			-		N		-			text
	// Y			N		-		-			""
	// Y			Y		N		N			var
	// Y			Y		N		Y			****
	// Y			Y		Y		N			****
	// Y			Y		Y		Y			****
	//
	// TL: this table is not 100% implemented yet.  When needsVar=N and
	// isPass=Y, it still displays text instead of stars.  This is because
	// at this point in the code, we do not know anything about the target
	// yet, whether it is a password box or not.  That check does not
	// happen until commandExecutionEnvironment.preview gets called.
	//
	// So, effectively, isPassword is only set and consulted when slop is
	// being generated, not during playback.  This is a bug.
	*/
	var oldVal = this.findTarget().value;
	var previewString = "";
	var stars = "********";
	if (this.string.needsVars()) {
		if (this.string.hasNeededVars()) {
			if (this.isPassword == true || this.string.isSecret()) {
				previewString = stars;
			} else {
				previewString = oldVal + this.string.getValue();
			}
		} else {
			previewString = '';
		}
	} else {
		if (this.isPassword == true) {
			previewString = stars;
		} else {
			previewString = oldVal + this.string.getValue();
		}
	}
	return previewString;
}


// ===================================
// =========== CLICK =================
// ===================================
CoscripterCommand.prototype.createClickFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.ClickCommand(slop, execEnv);
}

CoscripterCommand.prototype.createClickFromParams = function (originalEvent, label, type, ctrlP) {
	var clickCmd = new CoscripterCommand.prototype.ClickCommand();
	// utils is already defined in contentScripts
	// labeler is already defined in contentScripts
	clickCmd.originalEvent = originalEvent;
	clickCmd.controlP = ctrlP;
	clickCmd.URL = originalEvent.target.ownerDocument.URL	// maybe here is the right place?


	if (type == labeler.WEBTYPES.TABLECELL) { // use a special TableTargetSpec
		clickCmd.targetSpec = new CoscripterCommand.prototype.TableTargetSpec()
		clickCmd.targetSpec.targetColumnLabel = new CoscripterCommand.prototype.VariableValue(label[0])
		clickCmd.targetSpec.targetColumnNumber = new CoscripterCommand.prototype.VariableValue(label[1])
		clickCmd.targetSpec.targetRowNumber = new CoscripterCommand.prototype.VariableValue(label[2])
		//clickCmd.targetSpec.targetTableLabel = new CoscripterCommand.prototype.VariableValue(String(label[3]))
		clickCmd.targetSpec.targetLabel = clickCmd.targetSpec.getTargetLabel()
		clickCmd.targetSpec.targetType = type;
	}
	else if (type == labeler.WEBTYPES.DOJOWIDGET) {
		clickCmd.targetSpec = label	// the targetSpec was passed in using the 'label' parameter
		clickCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(clickCmd.targetSpec.targetLabel)
		clickCmd.targetSpec.subcomponentLabel = new CoscripterCommand.prototype.VariableValue(clickCmd.targetSpec.subcomponentLabel)
		//clickCmd.targetSpec.targetType = type;	// the CA barWidget breaks in handleEvent's postprocessing call to listTargetMatches if the
		// targetType is null.  But I think the DojoWidgetTargetSpec's toSlop method
		// relies on it being null for some kinds of dojowidgets.  (AC)
		if (clickCmd.targetSpec.action) clickCmd.type = clickCmd.targetSpec.action
	}
	else {
		clickCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
		clickCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
		clickCmd.targetSpec.targetType = type;
		if (originalEvent != null) {
			clickCmd.targetSpec.clickLoc = this.getClickLoc(originalEvent, utils)
			clickCmd.targetSpec.URL = originalEvent.target.ownerDocument.URL
			// maybe here is the right place?
			// maybe call it windowURL
		}
	}

	// this must be done explicitly for every command created from params
	clickCmd.execEnv = execEnv;

	return clickCmd;
}

/////////////////////////////////////////////
//	CoscripterCommand.prototype.ClickCommand
/////////////////////////////////////////////
CoscripterCommand.prototype.ClickCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.ClickCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.CLICK;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.ClickCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.ClickCommand.prototype.getAction = function () {
	if (this.type == "click" && this.controlP == true) return "control-click"
	else return this.type;
}

CoscripterCommand.prototype.ClickCommand.prototype.getTargetType = function () {
	if (this.targetSpec) {
		if (this.targetSpec.getTargetType) return this.targetSpec.getTargetType();
		return this.targetSpec.targetAreaType
	}
	return null;
}

CoscripterCommand.prototype.ClickCommand.prototype.toString = function () {
	return "find target '" + this.targetSpec.toString() + "' and " + this.controlP ? "control-" : "" + "click it";
}

CoscripterCommand.prototype.ClickCommand.prototype.toSlop = function () {
	var targetSlop = ""
	if (this.targetSpec.widgetClass) {	// dojoTargetSpec.toSlop figures out the entire command's slop
		this.targetSpec.action = this.getAction()
		targetSlop = this.targetSpec.toSlop()
		return targetSlop
	}

	if (targetSlop.slice(0, 2) == '\"/') {	//XPath
		theText = this.getAction() + " x" + targetSlop.substring(0, targetSlop.length - 6) 	// remove ' xpath' from the end
		theText += " at (" + this.targetSpec.getClickLocX() + "," + this.targetSpec.getClickLocY() + ")"
		return theText
	}
	return this.getAction() + " the " + this.targetSpec.toSlop();
}

CoscripterCommand.prototype.ClickCommand.prototype.variabilize = function (database) {
	//kludge: don't variabilize table cells for now (AC)
	if (this.targetSpec.targetType != "cell") return this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.ClickCommand.prototype.needsVars = function () {
	return this.targetSpec.needsVars();
}

CoscripterCommand.prototype.ClickCommand.prototype.fillInVars = function (database) {
	this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.ClickCommand.prototype.hasNeededVars = function () {
	if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE ||
		this.targetSpec.tableType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE)
		return true;	//having a target is good enough until we add VariableValues for row and column references
	return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.ClickCommand.prototype.execute = function (thenDoThis, options) {
	//debug('execute: click ' + this.targetSpec.getTargetLabel() + '\n');
	if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE ||
		this.targetSpec.tableType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE) {
		// go to the url of this link
		var cellReference = this.targetElement
		var url = cellReference.tableElement.getMetaData(cellReference.tableIndex, cellReference.rowIndex - 1, cellReference.columnIndex - 1)
		this.execEnv.Goto(url, this.coScripterChromeWindow, thenDoThis, options);
	}
	else {
		//debug("execute click on target of type: " + this.targetElement.nodeName)
		//this.targetElement = this.findTarget()
		if (!this.targetElement) {
			throw new Exception("ClickCommand's execute method does not have a targetElement");
		}
		if (this.targetSpec.xpath) { // Need a way to specify *where* to click on the target
			// I'm using the "options" parameter, since I don't want to add a this.clickLoc parameter to this.execEnv.Click (AC)
			options.clickLoc = this.targetSpec.clickLoc
		}
		this.clearPreview()	// need finer-tuned event notification in exec-engine, so we can Preview the next line as soon as we advance to it, but before we are about to execute it in _run.
		this.execEnv.Click(this.targetElement, thenDoThis, this.controlP, false, options);
	}
}

//  ******** This is an example where we need the full, original event.
// need full event
CoscripterCommand.prototype.getClickLoc = function (theEvent, utils) {
	var boundingRect = theEvent.target.getBoundingClientRect()
	var clientX = boundingRect.left
	var clientY = boundingRect.top
	var x = theEvent.x
	var y = theEvent.y
	var loc = {}
	loc.x = (clientX - x).toFixed(0)
	loc.y = (clientY - y).toFixed(0)
	//debug("getClickLoc: previously got " + loc.x + "," + loc.y)

	var position = utils.getNodePosition(theEvent.target)
	loc.x = position.x.toFixed(0)
	loc.y = position.y.toFixed(0)
	//debug("getClickLoc: now we get " + loc.x + "," + loc.y)
	return loc
},

	CoscripterCommand.prototype.ClickCommand.prototype.autoWait = function () {
		return true;
	}


// ===================================
// =========== MOUSEOVER =================
// ===================================
// Mouseover is not recordable, just executable
CoscripterCommand.prototype.createMouseoverFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.MouseoverCommand(slop, execEnv);
}

CoscripterCommand.prototype.createMouseoverFromParams = function (originalEvent, label, type, ctrlP) {
	var mouseoverCmd = new CoscripterCommand.prototype.MouseoverCommand();
	var utils = mouseoverCmd.utils;
	var labeler = mouseoverCmd.labeler;

	mouseoverCmd.originalEvent = originalEvent;
	mouseoverCmd.controlP = ctrlP;

	if (type == labeler.WEBTYPES.TABLECELL) { // use a special TableTargetSpec
		mouseoverCmd.targetSpec = new CoscripterCommand.prototype.TableTargetSpec()
		mouseoverCmd.targetSpec.targetColumnLabel = new CoscripterCommand.prototype.VariableValue(label[0])
		mouseoverCmd.targetSpec.targetColumnNumber = new CoscripterCommand.prototype.VariableValue(label[1])
		mouseoverCmd.targetSpec.targetRowNumber = new CoscripterCommand.prototype.VariableValue(label[2])
		//mouseoverCmd.targetSpec.targetTableLabel = new CoscripterCommand.prototype.VariableValue(String(label[3]))
		mouseoverCmd.targetSpec.targetLabel = mouseoverCmd.targetSpec.getTargetLabel()
		mouseoverCmd.targetSpec.targetType = type;
	}
	else if (type == labeler.WEBTYPES.DOJOWIDGET) {
		mouseoverCmd.targetSpec = label	// the targetSpec was passed in using the 'label' parameter
		mouseoverCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(mouseoverCmd.targetSpec.targetLabel)
		mouseoverCmd.targetSpec.subcomponentLabel = new CoscripterCommand.prototype.VariableValue(mouseoverCmd.targetSpec.subcomponentLabel)
		//mouseoverCmd.targetSpec.targetType = type;	// the CA barWidget breaks in handleEvent's postprocessing call to listTargetMatches if the
		// targetType is null.  But I think the DojoWidgetTargetSpec's toSlop method
		// relies on it being null for some kinds of dojowidgets.  (AC)
		if (mouseoverCmd.targetSpec.action) mouseoverCmd.type = mouseoverCmd.targetSpec.action
	}
	else {
		mouseoverCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
		mouseoverCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
		mouseoverCmd.targetSpec.targetType = type;
		if (originalEvent != null) {
			mouseoverCmd.targetSpec.clickLoc = this.getClickLoc(originalEvent, utils)
		}
	}

	// this must be done explicitly for every command created from params
	mouseoverCmd.execEnv = execEnv;

	return mouseoverCmd;
}

CoscripterCommand.prototype.MouseoverCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.MouseoverCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.CLICK;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.MouseoverCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.MouseoverCommand.prototype.getAction = function () {
	if (this.type == "mouseover" && this.controlP == true) return "control-mouseover"
	else return this.type;
}

CoscripterCommand.prototype.MouseoverCommand.prototype.getTargetType = function () {
	if (this.targetSpec) {
		if (this.targetSpec.getTargetType) return this.targetSpec.getTargetType();
		return this.targetSpec.targetAreaType
	}
	return null;
}

CoscripterCommand.prototype.MouseoverCommand.prototype.toString = function () {
	return "find target '" + this.targetSpec.toString() + "' and " + this.controlP ? "control-" : "" + "mouseover it";
}

CoscripterCommand.prototype.MouseoverCommand.prototype.toSlop = function () {
	var targetSlop = ""
	if (this.targetSpec.widgetClass) {	// dojoTargetSpec.toSlop figures out the entire command's slop
		this.targetSpec.action = this.getAction()
		targetSlop = this.targetSpec.toSlop()
		return targetSlop
	}

	if (targetSlop.slice(0, 2) == '\"/') {	//XPath
		theText = this.getAction() + " x" + targetSlop.substring(0, targetSlop.length - 6) 	// remove ' xpath' from the end
		theText += " at (" + this.targetSpec.getClickLocX() + "," + this.targetSpec.getClickLocY() + ")"
		return theText
	}
	return this.getAction() + " the " + this.targetSpec.toSlop();
}

CoscripterCommand.prototype.MouseoverCommand.prototype.variabilize = function (database) {
	//kludge: don't variabilize table cells for now (AC)
	if (this.targetSpec.targetType != "cell") this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.MouseoverCommand.prototype.needsVars = function () {
	return this.targetSpec.needsVars();
}

CoscripterCommand.prototype.MouseoverCommand.prototype.fillInVars = function (database) {
	this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.MouseoverCommand.prototype.hasNeededVars = function () {
	if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE ||
		this.targetSpec.tableType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE)
		return true;	//having a target is good enough until we add VariableValues for row and column references
	return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.MouseoverCommand.prototype.execute = function (thenDoThis, options) {
	//debug('execute: mouseover ' + this.targetSpec.getTargetLabel() + '\n');
	//debug("execute mouseover on target of type: " + this.targetElement.nodeName)
	//this.targetElement = this.findTarget()
	if (!this.targetElement) {
		throw new Exception("MouseoverCommand's execute method does not have a targetElement");
	}
	if (this.targetSpec.xpath) { // Need a way to specify *where* to mouseover on the target
		// I'm using the "options" parameter, since I don't want to add a this.clickLoc parameter to this.execEnv.Mouseover (AC)
		options.clickLoc = this.targetSpec.clickLoc
	}
	this.clearPreview()	// need finer-tuned event notification in exec-engine, so we can Preview the next line as soon as we advance to it, but before we are about to execute it in _run.
	this.execEnv.Mouseover(this.targetElement, thenDoThis, this.controlP, false, options);
}

CoscripterCommand.prototype.MouseoverCommand.prototype.autoWait = function () {
	return true;
}


// ===================================
// =========== SWITCH ================
// ===================================
CoscripterCommand.prototype.createSwitchFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.SwitchCommand(slop, execEnv);
}

CoscripterCommand.prototype.createSwitchFromParams = function (originalEvent, label, type, ctrlP) {
	var switchCmd = new CoscripterCommand.prototype.SwitchCommand();

	switchCmd.originalEvent = originalEvent;
	switchCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
	switchCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
	switchCmd.targetSpec.targetType = type;
	switchCmd.controlP = ctrlP;

	// this must be done explicitly for every command created from params
	switchCmd.execEnv = execEnv;

	return switchCmd;
}

CoscripterCommand.prototype.SwitchCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.SwitchCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.SWITCH;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.SwitchCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.SwitchCommand.prototype.toString = function () {
	return "switch to tab '" + this.targetSpec.toString() + "'";
}

CoscripterCommand.prototype.SwitchCommand.prototype.toSlop = function () {
	return this.getAction() + " to the " + this.targetSpec.toSlop();
}

CoscripterCommand.prototype.SwitchCommand.prototype.variabilize = function (database) {
	this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.SwitchCommand.prototype.needsVars = function () {
	return this.targetSpec.needsVars();
}

CoscripterCommand.prototype.SwitchCommand.prototype.fillInVars = function (database) {
	this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.SwitchCommand.prototype.hasNeededVars = function () {
	return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.SwitchCommand.prototype.canExecute = function () {
	// dump('SwitchCommand.canExecute\n')
	// TODO: (findTab !=null){return true ;}else{ return false;}
	return true; // for now
}

CoscripterCommand.prototype.SwitchCommand.prototype.execute = function (thenDoThis, options) {
	//dump('EXECUTE: switch ' + this.targetSpec.getTargetLabel() + '\n');
	this.targetTab = this.findTarget()// hmm findTab?
	this.execEnv.Switch(this.targetTab, thenDoThis, this.controlP, options);
}

CoscripterCommand.prototype.SwitchCommand.prototype.autoWait = function () {
	// TL: Someday this could be true if we write code that knows how to detect
	// that the specified tab exists; for now, return false
	return false;
}


// ====================================
// =========== CLOSE (TAB) ============
// ====================================
CoscripterCommand.prototype.createCloseFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.CloseCommand(slop, execEnv);
}

CoscripterCommand.prototype.createCloseFromParams = function (originalEvent, label, type) {
	var switchCmd = new CoscripterCommand.prototype.CloseCommand();

	switchCmd.originalEvent = originalEvent;
	switchCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
	switchCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
	switchCmd.targetSpec.targetType = type;

	// this must be done explicitly for every command created from params
	switchCmd.execEnv = execEnv;

	return switchCmd;
}

CoscripterCommand.prototype.CloseCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.CloseCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.CLOSE;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.CloseCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.CloseCommand.prototype.toString = function () {
	return "close tab '" + this.targetSpec.toString() + "'";
}

CoscripterCommand.prototype.CloseCommand.prototype.toSlop = function () {
	return this.getAction() + " the " + this.targetSpec.toSlop() + ' tab';
}

CoscripterCommand.prototype.CloseCommand.prototype.variabilize = function (database) {
	this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.CloseCommand.prototype.needsVars = function () {
	return this.targetSpec.needsVars();
}

CoscripterCommand.prototype.CloseCommand.prototype.fillInVars = function (database) {
	this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.CloseCommand.prototype.hasNeededVars = function () {
	return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.CloseCommand.prototype.canExecute = function () {
	// dump('CloseCommand.canExecute\n')
	// TODO: (findTab !=null){return true ;}else{ return false;}
	return true; // for now
}

CoscripterCommand.prototype.CloseCommand.prototype.execute = function (thenDoThis, options) {
	//dump('EXECUTE: close ' + this.targetSpec.getTargetLabel() + '\n');
	this.targetTab = this.findTarget()// hmm findTab?
	this.execEnv.Close(this.targetTab, thenDoThis, this.controlP, options);
}

CoscripterCommand.prototype.CloseCommand.prototype.autoWait = function () {
	// TL: for now
	return false;
}


// ===================================
// =========== SELECT ================
// ===================================
CoscripterCommand.prototype.createSelectFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.SelectCommand(slop, execEnv);
}

CoscripterCommand.prototype.createSelectFromParams = function (originalEvent, label, type, itemTextToSelect, specialKey) {
	var selectCmd = new CoscripterCommand.prototype.SelectCommand();
	var utils = selectCmd.utils;
	var text = utils.trimAndStrip(itemTextToSelect)

	selectCmd.originalEvent = originalEvent;
	selectCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
	selectCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
	selectCmd.targetSpec.targetType = type;
	// This is a secondary target spec to describe the item to be selected from the listbox
	selectCmd.string = new CoscripterCommand.prototype.VariableValue(text);
	selectCmd.specialKey = specialKey	// "control" or "shift"

	// this must be done explicitly for every command created from params
	selectCmd.execEnv = execEnv;

	return selectCmd;
}

CoscripterCommand.prototype.SelectCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.SelectCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.SELECT;
	this.menuP = false	// is this a menu command? e.g. select the "File>New Tab" menu
	this.specialKey = null	// "control" or "shift" if that key was held down when the option was selected
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.SelectCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.SelectCommand.prototype.toString = function () {
	if (this.menuP) return "select the '" + this.targetSpec.toString()
	else return "find target '" + this.targetSpec.toString() + "' and select  '" + escape(this.string) + "'";
}

CoscripterCommand.prototype.SelectCommand.prototype.toSlop = function () {
	var textValue;

	if (this.targetSpec.targetType == "menu") {
		return "select the " + this.targetSpec.toSlop();
	}

	if (this.string.getMatchType() == this.parser.ParserConstants.CONTAINS) {
		textValue = 'the item that contains ' + this.string;
	} else if (this.string.getMatchType() == this.parser.ParserConstants.STARTSWITH) {
		textValue = "the item that starts with " + this.string;
	} else if (this.string.getMatchType() == this.parser.ParserConstants.ENDSWITH) {
		textValue = "the item that ends with " + this.string;
	} else if (this.string.getMatchType() == this.parser.ParserConstants.EQUALS) {
		textValue = "the item that equals " + this.string;
	} else {
		if (this.string.getValue() && typeof (this.string.getValue().test) == "function") {
			// It's a regular expression
			textValue = 'r"' + this.string.getValue().source + '"';
		} else {
			// Otherwise, it's a plain VariableValue; use the normal
			// toString() method on VariableValues to determine the value
			// (including database variables if necessary)
			textValue = this.string;
		}
	}
	var commandName = "select "
	if (this.specialKey == "shift") commandName = "shift-" + commandName
	if (this.specialKey == "control") commandName = "control-" + commandName
	return commandName + textValue + " from the " + this.targetSpec.toSlop();
}

CoscripterCommand.prototype.SelectCommand.prototype.variabilize = function (database) {
	if (!this.menuP) this.string.variabilize(database);
	this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.SelectCommand.prototype.needsVars = function () {
	if (this.menuP) return this.targetSpec.needsVars()
	else return this.string.needsVars() && this.targetSpec.needsVars();
}

CoscripterCommand.prototype.SelectCommand.prototype.fillInVars = function (database) {
	if (!this.menuP) this.string.fillInVars(database);
	this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.SelectCommand.prototype.hasNeededVars = function () {
	if (this.menuP) return this.targetSpec.hasNeededVars()
	else return this.string.hasNeededVars() && this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.SelectCommand.prototype.execute = function (thenDoThis, options) {
	//this.targetElement = this.findTarget();
	//dump('EXECUTE: select ' + this.string.getValue() + ' from ' + this.targetSpec.getTargetLabel() + '\n');
	this.execEnv.Select(this.targetElement, thenDoThis, this.specialKey, true, options);
}

CoscripterCommand.prototype.SelectCommand.prototype.autoWait = function () {
	return true;
}


// ===================================
// =========== Turn ==================
// ===================================
CoscripterCommand.prototype.createTurnFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.TurnCommand(slop, execEnv);
}

CoscripterCommand.prototype.createTurnFromParams = function (originalEvent, label, type, turnOnP) {
	var turnCmd = new CoscripterCommand.prototype.TurnCommand();

	turnCmd.originalEvent = originalEvent;
	turnCmd.turnon = turnOnP;
	turnCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
	turnCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
	turnCmd.targetSpec.targetType = type;

	// this must be done explicitly for every command created from params
	turnCmd.execEnv = execEnv;

	return turnCmd;
}

CoscripterCommand.prototype.TurnCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.TurnCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.TURN;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.TurnCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.TurnCommand.prototype.toString = function () {
	return "find target '" + this.targetSpec.toString() + "' and turn it  '" + this.turnon ? "on" : "off" + "'";
}

CoscripterCommand.prototype.TurnCommand.prototype.toSlop = function () {
	return "turn " + (this.turnon ? "on" : "off") + " the " + this.targetSpec.toSlop();
}

CoscripterCommand.prototype.TurnCommand.prototype.variabilize = function (database) {
	this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.TurnCommand.prototype.needsVars = function () {
	return this.targetSpec.needsVars();
}

CoscripterCommand.prototype.TurnCommand.prototype.fillInVars = function (database) {
	this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.TurnCommand.prototype.hasNeededVars = function () {
	return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.TurnCommand.prototype.execute = function (thenDoThis, options) {
	//dump('EXECUTE: turn ' + this.turnon + ' the ' + this.targetSpec.getTargetLabel() + '\n');
	//this.targetElement = this.findTarget();
	this.execEnv.Select(this.targetElement, thenDoThis, this.specialKey, this.turnon, options);
}

CoscripterCommand.prototype.TurnCommand.prototype.autoWait = function () {
	return true;
}


// ===================================
// =========== Open ==================
// ===================================
// Open a scratchtable
CoscripterCommand.prototype.createOpenFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.OpenCommand(slop, execEnv);
}

CoscripterCommand.prototype.createOpenFromParams = function (originalEvent, tableName) {
	var openCmd = new CoscripterCommand.prototype.OpenCommand();

	openCmd.originalEvent = originalEvent;
	openCmd.tableName = tableName;

	// this must be done explicitly for every command created from params
	openCmd.execEnv = execEnv;

	return openCmd;
}

CoscripterCommand.prototype.OpenCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.OpenCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.OPEN;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.OpenCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.OpenCommand.prototype.toString = function () {
	return "open the " + this.tableName.toString() + " scratchtable";
}

CoscripterCommand.prototype.OpenCommand.prototype.toSlop = function () {
	return "open the " + this.tableName.toString() + " scratchtable";
}

CoscripterCommand.prototype.OpenCommand.prototype.canExecute = function () {
	// ought to check whether the table exists
	return true;
}

CoscripterCommand.prototype.OpenCommand.prototype.execute = function (thenDoThis, options) {
	this.execEnv.Open(this.tableName, thenDoThis, options);
}

CoscripterCommand.prototype.OpenCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== Pause ==================
// ===================================
CoscripterCommand.prototype.createPauseFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.PauseCommand(slop, execEnv);
}

CoscripterCommand.prototype.createPauseFromParams = function (originalEvent, pauseLengthInSeconds) {
	var pauseCmd = new CoscripterCommand.prototype.PauseCommand();

	pauseCmd.originalEvent = originalEvent;
	pauseCmd.pauseLength = pauseLengthInSeconds;

	// this must be done explicitly for every command created from params
	pauseCmd.execEnv = execEnv;

	return pauseCmd;
}

CoscripterCommand.prototype.PauseCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.PauseCommand.baseConstructor.call(this, slop, execEnv);
	this.pauseLength = 5;
	this.type = CoscripterCommand.prototype.ACTIONS.PAUSE;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.PauseCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.PauseCommand.prototype.toString = function () {
	return "pause for " + this.pauseLength.toString() + "seconds";
}

CoscripterCommand.prototype.PauseCommand.prototype.toSlop = function () {
	return "pause " + this.pauseLength + " seconds";
}

CoscripterCommand.prototype.PauseCommand.prototype.canExecute = function () {
	return true;
}

CoscripterCommand.prototype.PauseCommand.prototype.execute = function (thenDoThis, options) {
	//dump('EXECUTE: pause ' + this.pauseLength + ' seconds\n');
	var mainChromeWindow = this.execEnv.getMainBrowserWindow()
	mainChromeWindow.setTimeout(thenDoThis, this.pauseLength * 1000);
}

CoscripterCommand.prototype.PauseCommand.prototype.autoWait = function () {
	return false;
}


// ========================================
// =========== Comment ====================
// ========================================
CoscripterCommand.prototype.createCommentFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.CommentCommand(slop, execEnv);
}

CoscripterCommand.prototype.CommentCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.CommentCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.COMMENT;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.CommentCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.CommentCommand.prototype.toString = function () {
	return "comment: " + this.getSlop();
}

CoscripterCommand.prototype.CommentCommand.prototype.preview = function () { }

CoscripterCommand.prototype.CommentCommand.prototype.canExecute = function () {
	return true;
}

CoscripterCommand.prototype.CommentCommand.prototype.execute = function (thenDoThis, options) {
	if (thenDoThis != null) {
		this.execEnv.callThenDoThis(thenDoThis)
	}
}

CoscripterCommand.prototype.CommentCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== You Command============
// ===================================
CoscripterCommand.prototype.YouCommand = function (slop, execEnv, nestedCommand) {
	CoscripterCommand.prototype.YouCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.YOU;
	this.nestedCommand = nestedCommand;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.YouCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.YouCommand.prototype.toString = function () {
	return this.slop;
}

CoscripterCommand.prototype.YouCommand.prototype.toSlop = function () {
	return this.toString();
}

CoscripterCommand.prototype.YouCommand.prototype.needsVars = function () {
	if (this.nestedCommand != null) {
		return this.nestedCommand.needsVars();
	} else {
		return false;
	}
}

CoscripterCommand.prototype.YouCommand.prototype.fillInVars = function (database) {
	if (this.nestedCommand != null) {
		return this.nestedCommand.fillInVars(database);
	} else {
		return false;
	}
}

CoscripterCommand.prototype.YouCommand.prototype.hasNeededVars = function () {
	if (this.nestedCommand != null) {
		return this.nestedCommand.hasNeededVars();
	} else {
		return true;
	}
}

CoscripterCommand.prototype.YouCommand.prototype.preview = function (color) {
	if (this.nestedCommand != null) {
		var options = { 'color': 'orange' };
		this.nestedCommand.preview(options);
	}
}

CoscripterCommand.prototype.YouCommand.prototype.canExecute = function () {
	return true;
}

CoscripterCommand.prototype.YouCommand.prototype.execute = function (thenDoThis, options) {
	// This is a no-op. If the user clicks Step or Run in the sidebar, exec-engine's findTargetAndExecuteStep moves to the next step.
	// If exec-engine's stepExecutedCallback encounters a You command, it runs the YOU_COMMAND callback. Coscripter implements this to Stop execution.
	if (thenDoThis != null) {
		this.execEnv.callThenDoThis(thenDoThis)
	}
}

CoscripterCommand.prototype.YouCommand.prototype.clearPreview = function () {
	if (this.nestedCommand != null) {
		this.nestedCommand.clearPreview();
	}
}

CoscripterCommand.prototype.YouCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== COPY ==================
// ===================================
CoscripterCommand.prototype.createCopyFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.CopyCommand(slop, execEnv);
}

CoscripterCommand.prototype.createCopyFromParams = function (originalEvent, label, type) {
	var copyCmd = new CoscripterCommand.prototype.CopyCommand()
	var labeler = copyCmd.labeler

	copyCmd.originalEvent = originalEvent
	if ((type != copyCmd.labeler.WEBTYPES.TABLECELL) && (type != copyCmd.labeler.WEBTYPES.SCRATCHTABLE)) {
		copyCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec()
		copyCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label)
		copyCmd.targetSpec.targetType = type
	}
	else { // use a special TableTargetSpec
		// NOTE recorder.js has additional code for a table cell with a simple label
		// _onCommand in command-generator sets
		// 	label = [treeColumnName, (treeColumn + 1), (treeRow + 1), "scratchtable"]
		copyCmd.targetSpec = new CoscripterCommand.prototype.TableTargetSpec()
		if (label[0]) copyCmd.targetSpec.targetColumnLabel = new CoscripterCommand.prototype.VariableValue(label[0])
		else copyCmd.targetSpec.targetColumnNumber = label[1]
		copyCmd.targetSpec.targetRowNumber = label[2]
		// copyCmd.targetSpec.targetTableLabel = new CoscripterCommand.prototype.VariableValue(String(label[3])) // used once we have multiple scratchtables
		copyCmd.targetSpec.targetLabel = copyCmd.targetSpec.getTargetLabel()
		copyCmd.targetSpec.targetType = labeler.WEBTYPES.TABLECELL;
		copyCmd.targetSpec.tableType = labeler.WEBTYPES.SCRATCHTABLE;
	}

	// this must be done explicitly for every command created from params
	copyCmd.execEnv = execEnv;

	return copyCmd
}

CoscripterCommand.prototype.CopyCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.CopyCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.COPY;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.CopyCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.CopyCommand.prototype.WEBPAGE = "webpage";
CoscripterCommand.prototype.CopyCommand.prototype.TABLE = "table";
CoscripterCommand.prototype.CopyCommand.prototype.TEXTBOX = "textbox";

CoscripterCommand.prototype.CopyCommand.prototype.toString = function () {
	//TODO other cases
	return "copy '" + (this.targetSpec ? this.targetSpec.toString() : "") + "'";
}

CoscripterCommand.prototype.CopyCommand.prototype.toSlop = function () {
	var targetSlop = this.targetSpec.toSlop()
	var theText = " the "
	return this.getAction() + theText + targetSlop;
}

CoscripterCommand.prototype.CopyCommand.prototype.variabilize = function (database) {
	//kludge: don't variabilize table cells for now (AC)
	if (this.targetSpec.targetType != "cell") this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.CopyCommand.prototype.needsVars = function () {
	if (this.targetSpec) {
		return this.targetSpec.needsVars();
	}
	else {
		return false;
	}
}

CoscripterCommand.prototype.CopyCommand.prototype.fillInVars = function (database) {
	if (this.targetSpec) this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.CopyCommand.prototype.hasNeededVars = function () {
	return true;	//having a target is good enough until we add VariableValues for row and column references
	//return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.CopyCommand.prototype.preview = function (options) {
	this.clearPreview();
	this.previewConfig = this.execEnv.preview(this, options);
}

/*
CoscripterCommand.prototype.CopyCommand.prototype.execute = function(thenDoThis, options){
	//dump('EXECUTE: copy ' + (this.targetSpec ? this.targetSpec.getTargetLabel() : '') + '\n');
	if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.TEXT){
		//this.targetElement = this.findTarget()
		this.execEnv.Copy(this.targetElement,thenDoThis,options);		
	}else if(this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.WEBPAGE){
		throw new Exception('not implemented');
	}else if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE) {
		this.execEnv.Copy(this.targetElement, thenDoThis, options);
	}else if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.TABLE){
		// doCommand into the scratchSpace table cell
		throw new Exception('not implemented'); 
	}else if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.TEXTBOX){
		//this.targetElement = this.findTarget()
		this.execEnv.Copy(this.targetElement, thenDoThis, options);
	}else if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.XPATH){
		//this.targetElement = this.findTarget()
		this.execEnv.Copy(this.targetElement, thenDoThis, options);
	}else{
		throw new Exception ('unexpected CopyCommand argument type: expected WEBPAGE, TABLE, TEXTBOX or TEXT');
	}
}
*/

CoscripterCommand.prototype.CopyCommand.prototype.execute = function (thenDoThis, options) {
	if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE) {	// autoWait returned false, so we need to get the target now
		this.targetElement = this.findTarget()
	}
	this.execEnv.Copy(this.targetElement, thenDoThis, options)
}

CoscripterCommand.prototype.CopyCommand.prototype.autoWait = function () {
	if (this.sourceType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE) return false;
	return true;
}


// ===================================
// =========== PASTE =================
// ===================================
CoscripterCommand.prototype.createPasteFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.PasteCommand(slop, execEnv);
}

CoscripterCommand.prototype.createPasteFromParams = function (originalEvent, label, type) {
	var pasteCmd = new CoscripterCommand.prototype.PasteCommand();
	var labeler = pasteCmd.labeler

	pasteCmd.originalEvent = originalEvent;
	if (type == labeler.WEBTYPES.SCRATCHTABLE) {
		pasteCmd.targetSpec = new CoscripterCommand.prototype.TableTargetSpec();
		if (label[0]) pasteCmd.targetSpec.targetColumnLabel = new CoscripterCommand.prototype.VariableValue(label[0])
		else pasteCmd.targetSpec.targetColumnNumber = label[1]
		pasteCmd.targetSpec.targetRowNumber = label[2]
		// pasteCmd.targetSpec.targetTableLabel = new CoscripterCommand.prototype.VariableValue(String(label[3])) // used once we have multiple scratchtables
		pasteCmd.targetSpec.targetLabel = pasteCmd.targetSpec.getTargetLabel()
		pasteCmd.targetSpec.targetType = labeler.WEBTYPES.TABLECELL;
		pasteCmd.targetSpec.tableType = labeler.WEBTYPES.SCRATCHTABLE;
	}
	else {
		pasteCmd.targetSpec = new CoscripterCommand.prototype.TargetSpec();
		pasteCmd.targetSpec.targetLabel = new CoscripterCommand.prototype.VariableValue(label);
		pasteCmd.targetSpec.targetType = type;
	}
	// this must be done explicitly for every command created from params
	pasteCmd.execEnv = execEnv;

	return pasteCmd;
}

CoscripterCommand.prototype.PasteCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.PasteCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.PASTE;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.PasteCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.PasteCommand.prototype.WEBPAGE = "webpage";
CoscripterCommand.prototype.PasteCommand.prototype.TABLE = "table";

CoscripterCommand.prototype.PasteCommand.prototype.toString = function () {
	return "'Paste '" + escape(this.execEnv.getClipboardContents()) + "' into '" + this.targetSpec.toString();
}

CoscripterCommand.prototype.PasteCommand.prototype.toSlop = function () {
	var targetSlop = this.targetSpec.toSlop()
	var intoText = " into the "
	return this.getAction() + intoText + targetSlop;
}

CoscripterCommand.prototype.PasteCommand.prototype.variabilize = function (database) {
	this.targetSpec.variabilize(database);
}

CoscripterCommand.prototype.PasteCommand.prototype.needsVars = function () {
	if (this.targetSpec) {
		return this.targetSpec.needsVars();
	}
	else {
		return false;
	}
}

CoscripterCommand.prototype.PasteCommand.prototype.fillInVars = function (database) {
	if (this.targetSpec) this.targetSpec.fillInVars(database);
}

CoscripterCommand.prototype.PasteCommand.prototype.hasNeededVars = function () {
	return true;	//having a target is good enough until we add VariableValues for row and column references
	//return this.targetSpec.hasNeededVars();
}

CoscripterCommand.prototype.PasteCommand.prototype.preview = function (options) {
	this.clearPreview();
	var contents = this.execEnv.getClipboardContents();
	if (options == null) {
		options = {};
	}
	options.overlaytext = contents;
	this.previewConfig = this.execEnv.preview(this, options);
}

CoscripterCommand.prototype.PasteCommand.prototype.findTarget = function () {
	var targetElement = this.execEnv.findTarget(this)
	if (this.destType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE) {
		// Comment in findTargetElementInFrame: 
		// it's inconsistent to not set matchingElement to the cell element in the scratchSpaceEditor. 
		// But XUL tables are indirect and require accessor methods. So we keep the row and column indices in the targetSpec.
		targetElement.rowNumber = this.rowNumber
		targetElement.columnNumber = this.columnNumber
	}
	this.targetElement = targetElement;
	return targetElement;
}

CoscripterCommand.prototype.PasteCommand.prototype.execute = function (thenDoThis, options) {
	//dump('EXECUTE: paste into ' + (this.targetSpec ? this.targetSpec.getTargetLabel() : '') + '\n');
	if (this.destType == CoscripterCommand.prototype.TARGETAREATYPE.WEBPAGE) {
		//this.targetElement = this.findTarget()
		this.execEnv.Paste(this.targetElement, thenDoThis, options);
	} else if (this.destType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE) {
		this.targetElement = this.findTarget()	// since hasNeededVars returns true, findTarget hasn't been called yet
		this.execEnv.Paste(this.targetElement, thenDoThis, options);
	} else if (this.destType == CoscripterCommand.prototype.TARGETAREATYPE.TABLE) {
		// paste into the table cell
		throw new Exception('not implemented');
	} else {
		throw new Exception('unexpected PasteCommand argument type: expected WEBPAGE, TABLE, TEXTBOX or TEXT');
	}
}

CoscripterCommand.prototype.PasteCommand.prototype.autoWait = function () {
	if (this.destType == CoscripterCommand.prototype.TARGETAREATYPE.SCRATCHTABLE) return false;
	return true;
}


// ===================================
// =========== Begin Extraction ======
// ===================================
CoscripterCommand.prototype.createBeginExtractionFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.BeginExtractionCommand(slop, execEnv);
}

CoscripterCommand.prototype.createBeginExtractionFromParams = function (originalEvent) {
	var beginExtractionCmd = new CoscripterCommand.prototype.BeginExtractionCommand();
	beginExtractionCmd.originalEvent = originalEvent;

	// this must be done explicitly for every command created from params
	beginExtractionCmd.execEnv = execEnv;

	return beginExtractionCmd;
}

CoscripterCommand.prototype.BeginExtractionCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.BeginExtractionCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.BEGIN_EXTRACTION;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.BeginExtractionCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.BeginExtractionCommand.prototype.toString = function () {
	return "begin extraction";
}

CoscripterCommand.prototype.BeginExtractionCommand.prototype.toSlop = function () {
	return "begin extraction";
}

CoscripterCommand.prototype.BeginExtractionCommand.prototype.canExecute = function () {
	return true;
}

CoscripterCommand.prototype.BeginExtractionCommand.prototype.execute = function (thenDoThis, options) {
	//dump('EXECUTE: begin extraction\n');
	this.execEnv.BeginExtraction(thenDoThis, options);
}

CoscripterCommand.prototype.BeginExtractionCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== End Extraction ========
// ===================================
CoscripterCommand.prototype.createEndExtractionFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.EndExtractionCommand(slop, execEnv);
}

CoscripterCommand.prototype.createEndExtractionCommandFromParams = function (originalEvent) {
	var endExtractionCmd = new CoscripterCommand.prototype.EndExtractionCommand();
	endExtractionCmd.originalEvent = originalEvent;

	// this must be done explicitly for every command created from params
	endExtractionCmd.execEnv = execEnv;

	return endExtractionCmd;
}

CoscripterCommand.prototype.EndExtractionCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.EndExtractionCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.END_EXTRACTION;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.EndExtractionCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.EndExtractionCommand.prototype.toString = function () {
	return "end extraction";
}

CoscripterCommand.prototype.EndExtractionCommand.prototype.toSlop = function () {
	return "end extraction";
}

CoscripterCommand.prototype.EndExtractionCommand.prototype.canExecute = function () {
	return true;
}

CoscripterCommand.prototype.EndExtractionCommand.prototype.execute = function (thenDoThis, options) {
	//dump('EXECUTE: end extraction\n');
	this.execEnv.EndExtraction(thenDoThis, options);
}

CoscripterCommand.prototype.EndExtractionCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== Extract ==================
// ===================================
// re-extracts the table on the current content page, using XPaths saved from the original interactive extraction.
CoscripterCommand.prototype.createExtractFromSlop = function (slop, execEnv) {
	var extractCmd = new CoscripterCommand.prototype.ExtractCommand(slop, execEnv);
	var tableStringMatch = slop.match(/the\s+(\S+)\s+scratchtable/i)
	extractCmd.tableName = "untitled"
	if (tableStringMatch) {
		extractCmd.tableName = tableStringMatch[1].slice(1, tableStringMatch[1].length - 1)
	}
	return extractCmd
}

CoscripterCommand.prototype.createExtractFromParams = function (originalEvent, tableName, overwriteP) {
	var extractCmd = new CoscripterCommand.prototype.ExtractCommand();

	extractCmd.originalEvent = originalEvent;
	extractCmd.tableName = tableName;
	extractCmd.overwriteP = overwriteP;

	// this must be done explicitly for every command created from params
	extractCmd.execEnv = execEnv;

	return extractCmd;
}

CoscripterCommand.prototype.ExtractCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.ExtractCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.EXTRACT;

	this.overwriteP = true
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.ExtractCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.ExtractCommand.prototype.toString = function () {
	return "extract the " + this.tableName.toString() + " scratchtable";
}

CoscripterCommand.prototype.ExtractCommand.prototype.toSlop = function () {
	return "extract the \"" + this.tableName.toString() + "\" scratchtable";
}

CoscripterCommand.prototype.ExtractCommand.prototype.canExecute = function () {
	// ought to check whether the table exists and there is an xPath for this page
	return true;
}

CoscripterCommand.prototype.ExtractCommand.prototype.execute = function (thenDoThis, options) {
	// This will open the table and optionally overwrite any existing data
	this.execEnv.Extract(this.tableName, this.overwriteP, thenDoThis, options);
}

CoscripterCommand.prototype.ExtractCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== Find ==================
// ===================================
CoscripterCommand.prototype.createFindFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.FindCommand(slop, execEnv);
}

CoscripterCommand.prototype.createFindFromParams = function (originalEvent, continueP, searchTerm, previousP) {
	var findCmd = new CoscripterCommand.prototype.FindCommand();

	findCmd.originalEvent = originalEvent;
	findCmd.continueFlag = continueP;
	if (searchTerm) findCmd.searchTerm.setVarOrVal(searchTerm)
	findCmd.previousFlag = previousP;

	// this must be done explicitly for every command created from params
	findCmd.execEnv = execEnv;
	return findCmd;
}

CoscripterCommand.prototype.FindCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.FindCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.FIND;

	this.originalEvent = null;
	this.continueFlag = false;	// indicates whether this is a new search or a continuation of a previous search
	this.searchTerm = new CoscripterCommand.prototype.VariableValue();	// if not a continuation, then this contains the term to search for
	this.previousFlag = false;	// if a continuation, then whether we are searching forward or backward

	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.FindCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.FindCommand.prototype.isContinuation = function () {
	return this.continueFlag;
}

CoscripterCommand.prototype.FindCommand.prototype.isPrevious = function () {
	return this.previousFlag;
}

CoscripterCommand.prototype.FindCommand.prototype.toString = function () {
	return this.toSlop()
}

CoscripterCommand.prototype.FindCommand.prototype.toSlop = function () {
	if (!this.continueFlag) {
		return "search for \"" + this.searchTerm.toString() + "\" on the current page";
	}
	else if (!this.previousFlag) {
		return "search for next";
	}
	else {
		return "search for previous";
	}
}

CoscripterCommand.prototype.FindCommand.prototype.hasTargetSpec = function () {
	return false;
}

CoscripterCommand.prototype.FindCommand.prototype.variabilize = function (database) {
	this.searchTerm.variabilize()
}

CoscripterCommand.prototype.FindCommand.prototype.needsVars = function () {
	return this.searchTerm.needsVars()
}

CoscripterCommand.prototype.FindCommand.prototype.fillInVars = function (database) {
	this.searchTerm.fillInVars(database)
}

CoscripterCommand.prototype.FindCommand.prototype.hasNeededVars = function () {
	return this.searchTerm.hasNeededVars()
}

CoscripterCommand.prototype.FindCommand.prototype.preview = function (options) {
	this.clearPreview();
}

CoscripterCommand.prototype.FindCommand.prototype.canExecute = function () {
	return this.searchTerm.hasNeededVars()
}

CoscripterCommand.prototype.FindCommand.prototype.findTarget = function () {
	return null;
}

CoscripterCommand.prototype.FindCommand.prototype.execute = function (thenDoThis, options) {
	//	dump('EXECUTE: ' + this.toString() + '\n');
	if (!this.continueFlag) {
		this.execEnv.Find(this.searchTerm.getValue(), thenDoThis, options);
	}
	else {
		this.execEnv.FindAgain(this.previousFlag, thenDoThis, options);
	}
}

CoscripterCommand.prototype.FindCommand.prototype.autoWait = function () {
	return false;
}


// ===================================
// =========== Unexecutable  Command==
// ===================================
CoscripterCommand.prototype.createUnexecutableFromSlop = function (slop, execEnv) {
	return new CoscripterCommand.prototype.UnexecutableCommand(slop, execEnv);
}

CoscripterCommand.prototype.UnexecutableCommand = function (slop, execEnv) {
	CoscripterCommand.prototype.UnexecutableCommand.baseConstructor.call(this, slop, execEnv);
	this.type = CoscripterCommand.prototype.ACTIONS.UNEXECUTABLE;
	return this;
}

JSInheritance.extend(CoscripterCommand.prototype.UnexecutableCommand, CoscripterCommand.prototype.Command);

CoscripterCommand.prototype.UnexecutableCommand.prototype.toString = function () {
	return "Unexecutable: " + this.slop;
}

CoscripterCommand.prototype.UnexecutableCommand.prototype.preview = function (options) {
}

CoscripterCommand.prototype.UnexecutableCommand.prototype.canExecute = function () {
	return false;
}

CoscripterCommand.prototype.UnexecutableCommand.prototype.execute = function (thenDoThis, options) {
	throw "Unexecutable command"
	if (thenDoThis != null) {
		this.execEnv.callThenDoThis(thenDoThis)
	}
}

CoscripterCommand.prototype.UnexecutableCommand.prototype.autoWait = function () {
	return false;
}
// ----------------------------------------------------------------------
// End of command definitions
// ----------------------------------------------------------------------


// ===================================
// =========== TargetSpec ============
// ===================================
CoscripterCommand.prototype.TargetSpec = function () {
	this.disambiguator = null;
	this.ordinal = null;
	this.targetLabel = null; // a VariableValue
	this.targetType = null;	// e.g. "radiobutton"
	this.clickLoc = null;	// e.g. {x:10, y:50} for XPaths, so we know the location of the click
	this.windowSpec = null;	// an optional description of the window containing the target
	return this;
}

CoscripterCommand.prototype.TargetSpec.prototype = {
	toString: function () {
		return this.toSlop();
	},

	getDisambiguator: function () {
		return this.disambiguator;
	},

	getTargetLabel: function () {
		return this.targetLabel.getValue();
	},

	getOrdinal: function () {
		if (this.ordinal) return this.ordinal.getValue();
		return null
	},

	getTargetType: function () {
		return this.targetType;
	},

	getClickLoc: function () {
		return this.clickLoc;
	},

	getClickLocX: function () {
		return this.getClickLoc().x;
	},

	getClickLocY: function () {
		return this.getClickLoc().y;
	},

	getMatchType: function () {
		return this.targetLabel.getMatchType();
	},

	setMatchType: function (match) {
		return this.targetLabel.setMatchType(match);
	},

	getWindowName: function () {
		if (!this.windowSpec) return ""
		return this.windowSpec.windowName
	},

	getWindowTitle: function () {
		if (!this.windowSpec) return ""
		return this.windowSpec.windowTitle
	},

	getWindowNumber: function () {
		if (!this.windowSpec) return ""
		return this.windowSpec.windowNumber
	},

	getWindowId: function () {
		if (!this.windowSpec) return ""
		return this.windowSpec.windowId
	},

	getWindowType: function () {
		if (!this.windowSpec) return ""
		return this.windowSpec.windowType
	},

	getWindowDescriptor: function () {
		if (!this.windowSpec) return ""
		return this.windowSpec.windowDescriptor
	},

	toSlop: function () {
		var parser = this.parser
		var labeler = this.labeler
		var u = utils

		if (this.xpath) return "x\"" + this.xpath + "\"";

		var str = "";
		// disambiguator from command-generator's handleEvent's postprocessing call to labeler.findDisambiguator
		if (this.disambiguator != null) str += this.disambiguator + " ";

		// ordinal
		if (this.ordinal != null) str += u.getOrdinal(this.getOrdinal()) + " ";

		// Construct the target label and target type phrase  e.g. "submit" button
		var targetType = this.getTargetType();
		if (targetType === null) targetType = "target";

		var matchType = this.targetLabel.getMatchType();
		var matchString = ""
		var labelSlop = this.targetLabel.toSlop()
		if (matchType === null) {	// Not a regular expression
			if (labelSlop == "" || labelSlop == "\"\"") {	// omit an empty label
				str += targetType;
			} else if (this.targetLabel.tableTargetSpec != null) { // tableTargetSpecs read better with the "that equals" syntax
				str += targetType + this.matchTypeToString(parser.ParserConstants.EQUALS) + labelSlop
			} else if (labelSlop.length > u.MAX_LABEL_LENGTH) {	// The label is very long, so truncate it and make a "starts with" label
				var shortLabel = labelSlop[0] + labelSlop.substring(1, u.MAX_LABEL_LENGTH) + labelSlop[0]	// labelSlop[0] is a quote mark
				str += targetType + " that starts with " + shortLabel;
			} else {
				str += labelSlop + " " + targetType;
			}
		} else str += targetType + this.matchTypeToString(matchType) + labelSlop;

		/* toSlop does not add the window descriptor, since it is often not displayed in the editor window
		// (When it is implied by previous commands, or when there is only one window)
		// Call getWindowDescriptor whenever it is needed */
		return str;
	},

	variabilize: function (database) {
		return this.targetLabel.variabilize(database);
		//if (this.ordinal) this.ordinal.variabilize(database); It's a  bad idea to variablilize the ordinal. For instance, if any db entry has a value of 2, "second" will be replaced by a variable
		// It's ok for the user to write a command that uses a variable for the ordinal, but we shouldn't record one.
	},

	needsVars: function () {
		return this.targetLabel.needsVars() || (this.ordinal && this.ordinal.needsVars());
	},

	fillInVars: function (database) {
		this.targetLabel.fillInVars(database)
		if (this.ordinal) this.ordinal.fillInVars(database);
	},

	hasNeededVars: function () {
		return this.targetLabel.hasNeededVars() && ((this.ordinal == null) || this.ordinal.hasNeededVars());
	},

	matchTypeToString: function (matchType) {
		var parser = this.parser
		switch (matchType) {
			case parser.ParserConstants.CONTAINS:
				return " that contains ";
			case parser.ParserConstants.STARTSWITH:
				return " that starts with ";
			case parser.ParserConstants.ENDSWITH:
				return " that ends with ";
			case parser.ParserConstants.EQUALS:
				return " that equals ";
			case "=":
				return "=";
			case ">":
				return ">";
			case "<":
				return "<";
		}
		return null;
	},

}

// ===================================
// =========== WindowSpec ============
// ===================================
// I'm currently using WindowSpec for the goto command, 
//but it should now be used to hold the window descriptors found optionally at the end of slop commands
//getWindowDescriptor, for example, is from the code for slop commands
CoscripterCommand.prototype.WindowSpec = function () {
	this.disambiguator = null;
	this.ordinal = null;
	this.windowId = null	// number assigned by yule, in the order they are encountered 
	this.dialogP = false	// true if the target is in a dialog box. Eventually this can be improved to specify *which* dialog box

	this.windowOrTab = null;	//set to "window" or "tab"
	this.poundsignP = false;
	this.number = null;			// variableValue. The window or tab number
	this.name = ""	// variableValue. document.title

	return this;
}

CoscripterCommand.prototype.WindowSpec.prototype = {
	getDisambiguator: function () {
		return this.disambiguator;
	},

	getOrdinal: function () {
		return this.ordinal;
	},

	getWindowName: function () {
		return (this.windowName ? this.windowName.toSlop() : "")
	},

	getWindowTitle: function () {
		return (this.windowTitle ? this.windowTitle.toSlop() : "")
	},

	getWindowNumber: function () {
		return (this.windowNumber ? this.windowNumber.toSlop() : "")
	},

	getWindowId: function () {
		return this.windowId;
	},

	getWindowType: function () {
		//return this.windowType;
		return this.windowOrTab
	},

	getWindowDescriptor: function () {
		// used by commands with a window descriptor at the end of their slop
		// so this isn't currently used by goto commands, but the two should eventually be merged.
		if (this.getWindowName()) {
			var windowDescriptor = " in the \"" + this.getWindowName() + "\" window";
		} else if (this.getWindowId() == 0) {
			windowDescriptor = " in the main window";
		} else if (this.getWindowId() != null) {
			windowDescriptor = " in window #" + this.getWindowId();
		} else {
			windowDescriptor = "";
		}
		if (this.getWindowType() == "dialog") {
			windowDescriptor = " in the dialog";
		}
		if (this.getWindowId() == "BrowserPreferences") {
			windowDescriptor = " in the \"BrowserPreferences\" window";
		}
		return windowDescriptor;
	},

	toString: function () {
		return this.toSlop();
	},

	toSlop: function () {
		// I'm currently using WindowSpec for the goto command, 
		//    but it should eventually also be merged with the window descriptors found optionally at the end of slop commands (AC)
		//    getWindowDescriptor, for example, is from the code for slop commands
		// go to window 2 -- this syntax refers to windows/tabs in the order in which they are encountered by the script. 
		//					So "window 1" is always the initial window. window/tab are interchangeable and mean the same thing.
		// go to window # 2 -- the browser windows in z-order starting with the frontmost
		// go to tab # 2 -- the tabs in the current browser window, numbered from left to right
		// go to the "Faces" window -- by window title. window/tab are interchangeable and mean the same thing.
		// go to the window that contains "Amazon"
		var parser = this.parser


		var str = "";
		// disambiguator from command-generator's handleEvent's postprocessing call to labeler.findDisambiguator
		if (this.disambiguator != null) str += this.disambiguator + " ";
		// ordinal
		if (this.ordinal != null) str += u.getOrdinal(this.getOrdinal()) + " ";

		var windowName = this.getWindowName()
		var number = this.getWindowNumber()
		var windowType = this.getWindowType()

		if (windowName) {	// either number or windowName is null
			str += " the "
			var matchType = this.windowName.getMatchType();
			str += windowType + " " + this.matchTypeToString(matchType) + " " + windowName
		}

		if (number != null) {
			str += windowType + (this.poundsignP ? " #" : "") + number
		}

		return str;
	},

	variabilize: function (database) {
		if (this.windowName) this.windowName.variabilize(database);
		if (this.number) this.number.variabilize(database);
	},

	needsVars: function () {
		return (
			(this.windowName) ? this.windowName.needsVars() : false ||
				(this.number) ? this.number.needsVars() : false
		)
	},

	fillInVars: function (database) {
		if (this.windowName) this.windowName.fillInVars(database);
		if (this.number) this.number.fillInVars(database);
	},

	hasNeededVars: function () {
		return (
			(this.windowName) ? this.windowName.hasNeededVars() : true &&
				(this.number) ? this.number.hasNeededVars() : true
		)
	},

	matchTypeToString: function (matchType) {
		var parser = this.parser
		switch (matchType) {
			case parser.ParserConstants.CONTAINS:
				return " that contains ";
			case parser.ParserConstants.STARTSWITH:
				return " that starts with ";
			case parser.ParserConstants.ENDSWITH:
				return " that ends with ";
			case parser.ParserConstants.EQUALS:
				return " that equals ";
			case "=":
				return "=";
			case ">":
				return ">";
			case "<":
				return "<";
		}
		return null;
	},

}	// end of WindowSpec


// ===================================
// =========== TableTargetSpec =======
// ===================================
CoscripterCommand.prototype.TableTargetSpec = function () {
	this.disambiguator = null;
	this.ordinal = null;

	this.targetLabel = null; // not used
	this.targetType = null;	//labeler.WEBTYPES.TABLECELL;
	this.tableType = null;	//labeler.WEBTYPES.SCRATCHTABLE or labeler.WEBTYPES.TABLE (table in a content page)

	this.clickLoc = null;	// e.g. {x:10, y:50} for XPaths, so we know the location of the click
	this.windowId = null
	this.windowType = ""	// e.g. content, dialog
	this.windowName = ""	// document.title
	this.tabNumber = null	// e.g. for a tabbed browser
	this.isDialogP = false	// true if the target is in a dialog box. Eventually this can be improved to specify *which* dialog box

	this.targetColumnLabel = null;	// a variableValue.  EITHER the targetColumnLabel OR the targetColumnNumber should be non-null.
	this.targetColumnNumber = null;	// a number literal	// (AC) I want to change this to a VVO that evaluates to a number. So 'the "3" column' is different from 'the number 3 column' (which equals 'column 3')
	this.targetRowLabel = null;		// a variableValue. EITHER the targetRowLabel OR the targetRowNumber should be non-null.
	// We don't record any row labels -- we always use the row number.
	//But a user could specify a value in *any cell* in a row as a label for that row. This hasn't been implemented yet. (AC)
	this.targetRowNumber = null;	// a number VVO 
	// targetTableLabel: For the time being, there is just a single scratchtable. But eventually there will be multiple scratchtables and content tables (AC)
	this.targetTableLabel = null;

	return this;
}

CoscripterCommand.prototype.TableTargetSpec.prototype = {
	getDisambiguator: function () {
		return this.disambiguator;
	},

	getOrdinal: function () {
		if (this.ordinal) return this.ordinal.getValue();
		return null
	},

	getTargetLabel: function () {
		return ""	// not used
	},

	getTargetType: function () {
		return this.targetType;
	},

	getTableType: function () {
		return this.tableType
	},

	getClickLoc: function () {
		return this.clickLoc;
	},

	getClickLocX: function () {
		return this.getClickLoc().x;
	},

	getClickLocY: function () {
		return this.getClickLoc().y;
	},

	getWindowName: function () {
		return this.windowName
	},

	getWindowId: function () {
		return this.windowId;
	},

	getWindowType: function () {
		return this.windowType;
	},

	getWindowDescriptor: function () {
		if (this.getWindowName()) {
			var windowDescriptor = " in the \"" + this.getWindowName() + "\" window";
		} else if (this.getWindowId() == 0) {
			windowDescriptor = " in the main window";
		} else if (this.getWindowId() != null) {
			windowDescriptor = " in window #" + this.getWindowId();
		} else {
			windowDescriptor = "";
		}
		if (this.getWindowType() == "dialog") {
			windowDescriptor = " in the dialog";
		}
		if (this.getWindowId() == "BrowserPreferences") {
			windowDescriptor = " in the \"BrowserPreferences\" window";
		}
		return windowDescriptor;
	},

	getRowNumber: function () {

		if (this.targetRowNumber) return u.getNumValue(this.targetRowNumber)
		if (this.targetRowLabel) return u.getNumValue(this.targetRowLabel)
		return null
	},

	getColumnNumber: function () {

		var columnNumber
		var scratchSpaceUI = u.getCurrentScratchSpaceUI()
		var scratchSpaceEditor = scratchSpaceUI.getEditor()
		if (!scratchSpaceEditor) throw "Coscripter command's TableTargetSpec called, but there is no open scratchspace"
		if (this.targetColumnNumber) columnNumber = u.getNumValue(this.targetColumnNumber - 1)
		else if (this.targetColumnLabel) {
			var columnLabel = u.getStrValue(this.targetColumnLabel)
			columnNumber = scratchSpaceEditor.getDataColumnIndex(0, columnLabel)
		}
		if (columnNumber == -1) throw "Coscripter command's TableTargetSpec referenced non-existent column name: " + columnLabel
		return columnNumber + 1
	},

	getValue: function () {	// TableTargetSpec

		var scratchSpaceUI = u.getCurrentScratchSpaceUI()
		var scratchSpaceEditor = scratchSpaceUI.getEditor()
		if (!scratchSpaceEditor) throw "Coscripter command's TableTargetSpec called, but there is no open scratchspace"
		var rowNumber = this.getRowNumber()
		var columnNumber = this.getColumnNumber()
		var scratchtableCellValue = scratchSpaceEditor.getData(0, rowNumber - 1, columnNumber - 1)
		return scratchtableCellValue;
	},

	setValue: function (value) {	// TableTargetSpec

		var scratchSpaceUI = u.getCurrentScratchSpaceUI()
		var scratchSpaceEditor = scratchSpaceUI.getEditor()
		if (!scratchSpaceEditor) throw "Coscripter command's TableTargetSpec called, but there is no open scratchspace"
		var rowNumber = this.getRowNumber()
		var columnNumber = this.getColumnNumber()
		scratchSpaceEditor.setData(0, rowNumber - 1, columnNumber - 1, value)
	},

	toString: function () {
		return this.toSlop();
	},

	toSlop: function () {

		var str = "";
		if (this.ordinal != null) str += u.getOrdinal(this.getOrdinal()) + " ";	// ordinal	
		/*
		// paste into scratchtable already has a label generated, so use it (AC)
		if (this.targetLabel != null) {
			str += "cell in " + this.targetLabel
		}	
		else str += "cell in " + this.columnSlop() + " of " + this.rowSlop()
		*/
		str += "cell in " + this.columnSlop() + " of " + this.rowSlop()
		str += " of the " + this.getTableType()
		return str;
	},

	variabilize: function (database) {
		if (this.targetColumnLabel) this.targetColumnLabel.variabilize(database);
		if (this.targetRowLabel) this.targetRowLabel.variabilize(database);
		if (this.ordinal) this.ordinal.variabilize(database);
	},

	needsVars: function () {
		return (
			(this.targetColumnLabel) ? this.targetColumnLabel.needsVars() : false ||
				(this.targetRowLabel) ? this.targetRowLabel.needsVars() : false ||
					(this.ordinal) ? this.ordinal.needsVars() : false
		)
	},

	fillInVars: function (database) {
		if (this.targetColumnLabel) this.targetColumnLabel.fillInVars(database);
		if (this.targetRowLabel) this.targetRowLabel.fillInVars(database);
		if (this.ordinal) this.ordinal.fillInVars(database);
	},

	hasNeededVars: function () {
		return (
			(this.targetColumnLabel) ? this.targetColumnLabel.hasNeededVars() : true &&
				(this.targetRowLabel) ? this.targetRowLabel.hasNeededVars() : true &&
					(this.ordinal) ? this.ordinal.hasNeededVars() : true
		)
	},

	columnSlop: function () {
		var str = "";
		if (this.targetColumnLabel) {	// either the label should be filled in with a variableValue, or there should be a targetColumnNumber literal.
			str += "the \"" + this.targetColumnLabel.getValue() + "\" column";
		} else if (this.targetColumnNumber) {
			str += "column " + this.targetColumnNumber;
		} else str += " the column";
		return str;
	},

	rowSlop: function () {
		var str = "";
		if (this.targetRowLabel) {	// either the label should be filled in with a variableValue, or there should be a targetRowNumber literal.
			str += "the " + this.targetRowLabel.getValue() + " row";
		} else if (this.targetRowNumber) {
			str += "row " + this.targetRowNumber
		} else str += " the row";
		return str;
	},
}	// TableTargetSpec


// ===================================
//					CellReference
// ===================================
// labeler.findTarget generally returns a pointer to a DOM element
// But XUL table cells are referenced by the DOM table element plus a columnIndex and a rowIndex
// So this special CellReference object is a way to refer to xul table cells
CoscripterCommand.prototype.CellReference = function () {
	this.tableElement = null;	// e.g. u.getCurrentScratchSpaceUI().getEditor()
	this.tableIndex = 0;	// since for now we are only using a single scratchtable (AC)
	this.rowIndex = null;
	this.columnIndex = null;
}


// ===================================
// =========== DojoWidgetTargetSpec =======
// ===================================
// Use the DojoWidgetTargetSpec for a target that is a (subcomponent of a) Dojo Widget
// Examples of generated command text:
// * click the body of the "Who Brings What" documentWorklet
// * uncheck the checkbox of the "New Todo" todoWorklet
// * enter "Allen's Home Page" into the "title" textbox of the "New Link" linkWorklet
// * select the "small" entry in the "fontSize" listbox of the "Who Brings What" documentWorklet
// * expand the "coyote point" entry in the "Allen Cypher's Coscripts" feedWorklet
// * expand "Princeton"'s "Graduate Students" entry in the "People" treeWidget of the "Universities" documentWorklet 
//		("Princeton"'s is a subcomponentDisambiguator)
CoscripterCommand.prototype.DojoWidgetTargetSpec = function () {
	// properties of all targetSpecs
	this.disambiguator = null;
	this.ordinal = null;
	this.action = "";  //e.g. "click" or ["collapse", "expand"]
	this.turnOnP = false;   // if the widget has two states, is the current action turning it on (opening, etc)?
	this.targetValue = "";	// e.g. "x-small", "sandy brown"
	this.targetLabel = null; // e.g. "coyote point", "fontSize" the text string used in a generated command to label this widgetNode
	this.targetType = null;	// e.g. "button", "slider" the text string used in a generated command to name this type of UI element
	this.target = null;	// self or a parent which is a subcomponent of the widget
	this.clickLoc = null;	// e.g. {x:10, y:50} for XPaths, so we know the location of the click
	this.windowId = null
	this.windowType = ""	// e.g. content, dialog
	this.windowName = ""	// document.title
	this.tabNumber = null	// e.g. for a tabbed browser
	this.isDialogP = false	// true if the target is in a dialog box. Eventually this can be improved to specify *which* dialog box

	// For dijits -- not sure if I'll use these.
	//this.wairole = null;	// "button" for TitlePane dojoWidget

	//  dojo-widget properties
	this.widgetClass = "";		// e.g. "lconn.dogear.SearchBar"
	// the value of the node's dojotype parameter or the widget's declaredClass 
	// 	Not sure I will always be able to get this. If not, it's a unique name given by the person 
	//     who writes the code to generate coscripter commands for this custom widget
	this.widgetType = "";   // e.g. "CurrencyTextBox" For a dijit, typically the last part of the widgetClass
	// hopefully a widget will never need a widgetName which is different from both targetType and widgetType (AC)
	//this.widgetName = "";   // the text string used in a generated command to name this type of widget e.g. "documentWorklet"
	this.subcomponentName = "";	// the text string used in a generated command to label this type of subcomponent of this widget e.g. "button"
	this.subcomponentLabel = "";	// the text label used in a generated command to label this type of subcomponent e.g. "addComment"
	// When the subcomponentName is not a common, overloaded name, like "button" 
	//	the subcomponentLabel will be null e.g. when subcomponentName = "body" in a documentWorklet
	this.multipleP = false;		// can there be more than one of this type of subcomponent in this widget?
	this.makeVisible = null;	// If a user action is required to make this subcomponent visible, the value of makeVisible is an array with
	//	index 0 is a string naming the event, such as "onmouseenters", and
	//	index 1 is the target of that event

	// this instance of the widget
	this.subcomponentNode = null;	// the html node that is the target 
	this.widgetNode = null;		// the html node for the dojo widget that contains this subcomponent target node
	this.widgetDisambiguator = "";	// If this widget instance is not uniquely identified by its widgetLabel and targetType,
	//    this is the text string the handleEvent postprocessor in command-generator created to disambiguate this node.
	this.subcomponentDisambiguator = "";	// If multipleP is true, this subcomponent node may not be uniquely identified by its subcomponentName and subcomponentLabel,
	//    This is the text string used to disambiguate this subcomponent instance.
	//	(If subcomponentLabel is null, this will be used as the label in the generated command text
	//		So far, this hasn't occurred: any subcomponent with a special subcomponentName like "body" has so far never appeared more than once in its widget.) 
	this.initialState = null;	// e.g. current color, checkbox turned on, current text. 
	this.newState = null;		// after this event is executed
	// this.subcomponentWidgetTargetSpec = null;	// if the value of this instance of the subcomponent is itself a widget, this is a pointer to its widgetTargetSpec
	// this.parentWidgetTargetSpec = null;	// if this instance of the widget is being used as a subcomponent of some other widget, this is a pointer to its widgetTargetSpec
	return this;
}

CoscripterCommand.prototype.DojoWidgetTargetSpec.prototype = {
	getAction: function () {
		if (typeof this.action == "object") {
			return this.turnOnP ? this.action[1] : this.action[0]
		}
		else return this.action;
	},

	getDisambiguator: function () {
		return this.disambiguator;
	},

	getTargetLabel: function () {
		return this.targetLabel
	},

	getOrdinal: function () {
		if (this.ordinal) return this.ordinal.getValue();
		return null
	},

	getTargetType: function () {
		return this.targetType;
	},

	getClickLoc: function () {
		return this.clickLoc;
	},

	getClickLocX: function () {
		return this.getClickLoc().x;
	},

	getClickLocY: function () {
		return this.getClickLoc().y;
	},

	getWindowName: function () {
		return this.windowName
	},

	getWindowId: function () {
		return this.windowId;
	},

	getWindowType: function () {
		return this.windowType;
	},

	getWindowDescriptor: function () {
		if (this.getWindowName()) {
			var windowDescriptor = " in the \"" + this.getWindowName() + "\" window";
		} else if (this.getWindowId() == 0) {
			windowDescriptor = " in the main window";
		} else {
			windowDescriptor = " in window #" + this.getWindowId();
		}
		if (this.getWindowType() == "dialog") {
			windowDescriptor = " in the dialog";
		}
		if (this.getWindowId() == "BrowserPreferences") {
			windowDescriptor = " in the \"BrowserPreferences\" window";
		}
		return windowDescriptor;
	},

	toString: function () {
		return this.toSlop();
	},

	toSlop: function () {

		var str = "";
		var type = this.subcomponentName || this.targetType

		// (AC) This method needs to be cleaned up:  it has evolved slowly as new widgets were added and is now convoluted.
		// Click commands assume that widget targetSpecs figure out the entire slop, which is a good idea.
		// CAssistantArtifactNode is particularly tricky: it is based on the inline editor dijit and requires a click in the widget to
		//create the INPUT node. So toSlop has to handle both a click and an enter command for this widget.
		// When cleaning up, it might be good to make Enter commands (and all commands) assume that widget targetSpecs figure out the entire slop.
		if (this.widgetClass == "artifactNode" && this.action == "click") return "click the " + this.targetLabel + " textbox"
		if (this.targetType == "textbox") {
			var targetLabelSlop = (this.targetLabel && (typeof this.targetLabel == "object")) ? this.targetLabel.toSlop() : this.targetLabel;
			str += targetLabelSlop + " " + type
			return str;
		}

		var targetValueSlop = (this.targetValue && (typeof this.targetValue == "object")) ? this.targetValue.toSlop() : this.targetValue;

		switch (type) {
			case "listbox": str += "select " + targetValueSlop + "in"
				break;
			case "textbox": str += "enter" + targetValueSlop + "into"
				break;
			case "item":
			case "section":
			case "checkbox":
			case "color":
			case "menuitem":
			case "tab":
				str += this.getAction()
				break;
			default: str += "click"
		}
		//labelSlop = this.subcomponentLabel ? "\"" + this.subcomponentLabel.toSlop() + "\"" : this.subcomponentLabel
		var subcomponentSlop = ""
		var subcomponentLabelSlop = (this.subcomponentLabel && (typeof this.subcomponentLabel == "object")) ? this.subcomponentLabel.toSlop() : this.subcomponentLabel;
		if (subcomponentLabelSlop && subcomponentLabelSlop != '""') subcomponentSlop = " the " + subcomponentLabelSlop + " " + type
		else if (this.subcomponentName) subcomponentSlop = " the " + type
		// targetType of tabContainer is null, since it is used for layout and we don't want it included in the generated command
		// targetType is, eg "section"
		var mainTargetSlop = ""
		if (this.targetType != "") {
			if (this.widgetDisambiguator) mainTargetSlop = " the \"" + this.widgetDisambiguator + "\"'s " + this.targetLabel.toSlop() + " " + this.targetType
			else if (this.ordinal) mainTargetSlop = " the " + u.getOrdinal(this.getOrdinal()) + " " + this.targetLabel.toSlop() + " " + this.targetType
			else mainTargetSlop = " the " + this.targetLabel.toSlop() + " " + this.targetType
		}
		var targetSlop = ""
		if (!mainTargetSlop) targetSlop = subcomponentSlop
		else if (!subcomponentSlop) targetSlop = mainTargetSlop
		else targetSlop = subcomponentSlop + " of " + mainTargetSlop

		return str + targetSlop;
	},

	variabilize: function (database) {
		if (this.subcomponentLabel && (typeof this.subcomponentLabel == "object")) this.subcomponentLabel.variabilize(database);
		if (this.targetLabel && (typeof this.targetLabel == "object")) this.targetLabel.variabilize(database);
		if (this.targetValue && (typeof this.targetValue == "object")) this.targetValue.variabilize(database);
	},

	needsVars: function () {
		return (this.subcomponentLabel.needsVars() && this.targetLabel.needsVars() && this.targetValue.needsVars())
	},

	fillInVars: function (database) {
		this.subcomponentLabel.fillInVars(database);
		this.targetLabel.fillInVars(database);
		this.targetValue.fillInVars(database);
	},

	hasNeededVars: function () {
		return (this.subcomponentLabel.hasNeededVars() && this.targetLabel.hasNeededVars() && this.targetValue.hasNeededVars())
	},

}	// DojoWidgetTargetSpec


// ===================================
// =========== VariableValue =========
// ===================================
// A variableValue can be a stringLiteral, personalDBValue, regexp (every label on the content page is tested against the regexp to see if it matches), 
//javascript (which evaluates to a string), a scratchtableCell's textContent, or a target element's textContent.
// Note that a regexp only makes sense when the variableValue is used as a label or in an IF comparison.  The other main use of a variableValue is as text to enter into a textbox.
// One of literal, dbkey, javascript, or tableTargetSpec will be filled in.
CoscripterCommand.prototype.VariableValue = function (literal) {
	if (typeof (literal) != "undefined")
		this.literal = literal;	// e.g. "submit"  // For a regexp, this.literal.test is "function"
	else
		this.literal = null;
	this.dbkey = null;
	this.dbval = null;
	this.secret = false;	// default to "not secret"
	this._needsvar = false;
	this._matchtype = null;
	this.targetAreaType = null;	//used by getValue.  set by strict-parser's parseVariableValue to commandComponent.TARGETAREATYPE.SCRATCHTABLE
	this.tableTargetSpec = null;	// used when the Variable is a cell in a table (this is the equivalent of a dbkey).
	this.javascript = null;
	return this;
}

CoscripterCommand.prototype.VariableValue.prototype = {
	setMatchType: function (type) {
		this._matchtype = type;
	},

	getMatchType: function (type) {
		return this._matchtype;
	},

	isSecret: function () {
		return this.secret;
	},

	// variableValue is used for labels. In that case, the value can come from a literal, the personal db, a regexp, javascript
	//or the text value of a target element, including a scratchtable.
	// That value can either be used directly or after a partial match phrase such as "contains" or "ends with" (AC)
	//////////////////////////////
	// VariableValue getValue()
	//////////////////////////////
	getValue: function (useRegExp) {	// VariableValue
		var parser = this.parser
		var labeler = this.labeler
		var commands = this.commands
		if (typeof (useRegExp) == "undefined") {
			/**
			 * Return the value of this variable when needed for execution.
			 * The "useRegExp" flag, if false, will not encase the value in a
			 * RegExp object (which is necessary for the findRegionElement method
			 * in the labeler).  The default behavior is to return a RegExp object
			 * in some conditions.
			 */
			useRegExp = true;	// default if not specified
		}

		var varValue = null
		if (this._needsvar) {	// db value
			varValue = this.dbval;
		} else if (this.literal !== null && typeof (this.literal.test) == "function") { // regexp
			varValue = this.literal;
		} else if (this.tableTargetSpec) {
			varValue = this.tableTargetSpec.getValue();
		} else if (this.javascript) {
			varValue = this.evaluateJavascript()
		} else {	// stringLiteral
			varValue = this.literal;
		}

		// check for a partial match phrase
		if (this.getMatchType() != null && useRegExp) {
			var matchTypeRegexp = this.matchTypeToRegexp(this.getMatchType(), varValue)
			if (!matchTypeRegexp) throw "variableValue getValue Exception: unknown matchtype "
			return matchTypeRegexp
		}
		else return varValue
	},

	// Returns the sloppy version of this variable reference
	/* isPassword?  needVar?		secret key?     result
	// Y              N				-				"your password"
	// N              N				-				literal string
	// Y              Y				Y				your "dbkey"
	// Y              Y				N				your "dbkey"
	// N              Y				N				your "dbkey" (e.g.  "value")
	// N              Y				Y				your "dbkey"
	*/
	toString: function () {
		if (this.dbkey != null) {
			var ret = 'your "' + this.dbkey + '"';
			/* don't include "e.g." any more -- it's too likely to be info the script creator doesn't want to share (AC)
			if (!this.secret && !isPassword) {
				ret += ' (e.g., ' + this.literal + ')';
			}
			*/
			return ret;
		} else {
			if (null == this.literal) {
				return "";
			} else {
				// this.literal can either be a string or a RegExp object
				// This is really stupid, but we can't check that using "instanceof".
				if (typeof (this.literal.test) == "function") {
					// If it's a regex
					return 'r"' + this.escapeQuotes(this.literal.source) + '"';
				} else {
					if (this.tableTargetSpec) {	// table cell
						return "the " + this.tableTargetSpec.toString()
					} else {
						if (this.javascript) {	// javascript
							return 'j"' + this.escapeQuotes(this.javascript) + '"'
						} else {
							// Otherwise it's a string
							return "\"" + this.escapeQuotes(this.literal) + "\"";
						}
					}
				}
			}
		}
	},

	toSlop: function () {
		return this.toString();
	},

	// Takes this.literal and tries to find a database key that has it as a value; if so, sets this up as a variable.
	// (AC) For a tab dijit this.literal' is an object, which seems right.
	// So in that case I use its textContent.  
	variabilize: function (database) {
		if (this.literal != null) {
			var literalValue = (typeof this.literal == 'object') ? this.literal.textContent : this.literal
			return literalValue;
			/* for now, don't use database or scratchtable
			var dbEntry = database.inverseLookupEntry(this.literal);
			if ( dbEntry ) {
				this.dbkey = dbEntry.ident.string;	//e.g. "work email"
				this.secret = dbEntry.secret;
				this._needsvar = true;
			} else {	// check the cells in the first row of the scratchtable
				
				var scratchSpaceUI = u.getCurrentScratchSpaceUI()
				if (!scratchSpaceUI) return;
				var scratchSpaceEditor = scratchSpaceUI.getEditor()
				if (!scratchSpaceEditor) return;
				for (var columnNumber=0; columnNumber<scratchSpaceEditor.getDataColumnCount(0); columnNumber++) {
					var scratchtableCellValue = scratchSpaceEditor.getData(0, 0, columnNumber)
					if (scratchtableCellValue == literalValue){
						this.tableTargetSpec = new CoscripterCommand.prototype.TableTargetSpec()
						this.tableTargetSpec.targetRowNumber = 1
						var columnLabel = new CoscripterCommand.prototype.VariableValue(scratchSpaceEditor.getDataColumnName(0, columnNumber))
						this.tableTargetSpec.targetColumnLabel = columnLabel
						this.tableTargetSpec.tableType = this.labeler.WEBTYPES.SCRATCHTABLE
						this.targetAreaType = this.commands.TARGETAREATYPE.SCRATCHTABLE
						this._needsvar = true;
						return;
					}
				}
			}
		}
			*/
		}
	},	// end of variabilize() for VariableValue

	// Set the needsvar variable, which determines whether this reference is a literal (false) or needs a database variable to be complete (true)
	setNeedVar: function (val) {
		this._needsvar = val;
	},

	needsVars: function () {
		return this._needsvar;
	},

	fillInVars: function (database) {
		// Look up this.dbkey in the database and retrieve the value
		if (this._needsvar && this.dbkey != null) {
			var entry = { key: this.dbkey, value: "" };
			database.lookupAlgorithm3Entry(entry);
			if (entry.value) {
				this.dbval = entry.value;
				this.secret = entry.secret;	// FYI, entry.secret is whether it was secret or not
			}
		} else if (this._needsvar && this.tableTargetSpec != null) {

			var scratchSpaceUI = u.getCurrentScratchSpaceUI()
			var scratchSpaceEditor = scratchSpaceUI.getEditor()
			var columnNumber = scratchSpaceEditor.getDataColumnIndex(0, this.tableTargetSpec.targetColumnLabel.toString(), 1) + 1
			var cellValue = scratchSpaceEditor.getData(tableIndex, 1, columnNumber)
			this.dbval = cellValue
		}
	},

	// Returns true iff this variable has the values needed
	hasNeededVars: function () {
		if (!this._needsvar) return true;	// If we don't need a variable, always return true
		return (this.dbval != null);	// Otherwise return true iff the value was found
	},

	escapeQuotes: function (s) {
		if (s != null)
			return s.replace("\"", "\\\"", "g");
		else
			return s;
	},

	setVarOrVal: function (val) {
		if (this._needsvar) {
			this.dbkey = val;
		} else {
			this.literal = String(val);
		}
	},

	matchTypeToRegexp: function (matchType, varValue) {
		var labeler = this.labeler
		var parser = this.parser
		var matchTypeRegexp = null
		if (matchType == parser.ParserConstants.CONTAINS) {
			matchTypeRegexp = new RegExp(".*" + labeler.regexEscape(varValue) + ".*");
		} else if (matchType == parser.ParserConstants.STARTSWITH) {
			matchTypeRegexp = new RegExp("^" + labeler.regexEscape(varValue) + ".*");
		} else if (matchType == parser.ParserConstants.ENDSWITH) {
			matchTypeRegexp = new RegExp(".*" + labeler.regexEscape(varValue) + "$");
		} else if (matchType == parser.ParserConstants.EQUALS) {
			matchTypeRegexp = new RegExp("^" + labeler.regexEscape(varValue) + "$");
		}
		return matchTypeRegexp
	},

	evaluateJavascript: function () {
		try {
			var sandbox = utils.Sandbox("http://www.example.com/");
			var evalResult = "";
			sandbox.testVal = 16
			sandbox.testStr = "36"
			// Add personalDB to the sandbox
			var personalDBArray = databaseToArray()
			sandbox.personalDB = personalDBArray
			// Add scratchtable array to the sandbox

			var scratchSpaceUI = u.getCurrentScratchSpaceUI()
			var scratchSpaceEditor = scratchSpaceUI ? scratchSpaceUI.getEditor() : null
			if (scratchSpaceEditor) {
				var scratchtableArray = []
				for (var rowNumber = 0; rowNumber < scratchSpaceEditor.getDataRowCount(0); rowNumber++) {
					var scratchtableRow = []
					for (var columnNumber = 0; columnNumber < scratchSpaceEditor.getDataColumnCount(0); columnNumber++) {
						var columnName = scratchSpaceEditor.getDataColumnName(0, columnNumber)
						var scratchtableCellValue = scratchSpaceEditor.getData(0, rowNumber, columnNumber)
						scratchtableRow[columnName] = scratchtableCellValue
					}
					scratchtableArray[rowNumber + 1] = scratchtableRow
				}
				sandbox.scratchtable = scratchtableArray
			}
			evalResult = utils.evalInSandbox(this.javascript, sandbox)
			return evalResult
		} catch (e) {
			throw "error in Coscripter command's VariableValue's evaluateJavascript: " + e.toString()
		}
	},

}	//  end of VariableValue

var commands = new CoscripterCommand();
