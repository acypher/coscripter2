// This file is in sidePanel. It used to be a contentScript
// it has the bottom half of the former execution-engine
// The top half is included in sidePanel.js
// (loadScript, setCurrentStepNumber, doRun, etc.)


/* CONTENTS /////////////////////////////////////////////// 
//	Runner
//	readRunnerData
//	moveToFirstStep
//	setCurrentStepNumber
//	compileAndRun
//
//	initializeStateVariables
//	doStep
//	doRun
//	doStop
//	loadScript
//	call
///////////////////////////////////////////////// 
//	Runner
//		findTargetAndExecuteStep
//		stepExecutedCallback
//		executeDialogCommand
//		advanceStep
//		findTargetOrWait
//
//		utility methods
//		event listeners
////////////////////////////////////////////////
*/

/////////////////////////////////////////
/////////////////////////////////////////
//		Runner (execEng)
/////////////////////////////////////////
/////////////////////////////////////////
// Runner used to be the top half of what used to be called execution-engine.
// The last half of execution-engine is now the execEng contentScript
// last line of this section is 
//		var runner = new Runner();
// How long to wait for an "if there is a" target to appear before we conclude that it will never appear
const AUTOWAIT_PERIOD = 30

// Step execution and control flow are handled by Runner
function Runner() {
	//  Eventually remove the db from Runner and move it to the Execution Environment
	this.db = null	// the personalDB to be used for filling in variables

	// Possible events you can listen for
	this.EVENTS = {
		CURRENT_STEP_SET: 'current_step_set',	// current_step_set(stepNumber, cmd) this step is now the current step
		STEP_READY: 'step_ready',			// step_ready(stepNumber, cmd, executable_details) this step has been parsed and checked to see if it is executable; executable_details is an object that provides info about whether it parsed and its target was found
		STEP_EXECUTED: 'step_executed',		// step_executed(stepNumber, cmd) this step completed execution
		STEPPED: 'stop_running',		// while single-stepping, a step has been completed
		SCRIPT_FINISHED: 'script_finished',	// script_finished() the script has finished executing
		SLOP_CHANGED: 'slop_changed',		// 'repeat' steps change the slop to show the current row #
		YOU_COMMAND: 'you_command',		// you_command(cmd, continueMethod) a you step has been encountered by stepExecutedCallback. You must call continueMethod() when ready to continue execution.
		// If findTargetAndExecuteStep encounters a you step, it executes it. This enables the user to resume execution by clicking Step or Run in the Coscripter sidebar.
		CLIP_COMMAND: 'clip_command',		// clip_command(cmd, domnode) the domnode is the result of the clip
		ERROR: 'error',				// error(stepNumber, cmd, error_details) there was an error on the specified step; error_details is an object that provides more info
	}

	// values for this.currentState
	this.STATES = {
		NEW_STEP: 'new step',			// 
		WAITING_FOR_TARGET: 'waiting for target',		// 
		FOUND_TARGET: 'found target',			// or there is no target
		EXECUTING: 'executing',				// 
		ADVANCE_STEP: 'advance step',			// 
		DONE: 'done',					// 
		ERROR: 'error'					// step failed to execute properly
	}
	this.currentState = null

	this.repeatStepData = {	// eventually move this inside the repeat step, so we can handle nested repeats
		currentScratchtableRowNumber: null,
		infiniteLoopP: false,
		terminatedP: false,
		firstIterationP: false
	}

	this._cb = new Array()	// Callback map

	this.stepList = []	// List of command objects (created by the compiler)

	// A 'step' is a step in this.stepList. steps are 0-based. stepNumber is an index into this.stepList, and it corresponds to line numbers in the text editor and the Procedure's body lines.
	this.currentStepNumber = 0
	this.currentStep = null

	this.inRunModeP = false	// true when a script is set to run automatically. (not Stepping or Stopped. It may be executing a Pause or Wait step, or Waiting for a You step to be performed manually)
	this.stopP = false		// set to true when you want to stop Running
	// TL: adding yet another bit of state (yuck) to handle one specific case where control never returns to our code after we synthesize a click event on a radiobutton.  
	//See bug [#88674] Execution hangs on a "turn on radio button" step (also in M3), and bug [#104308] Recording stops working when a step is interrupted.
	this.stepBeingExecuted = false

	this.autowaitTimeoutID = null	// the timeoutID from window.setTimeout which can be used to clear the timeout. The autowait is used to wait until the step's target appears on the current page
	this.autowaitSecondsRemaining = null

	this.wrappedJSObject = this

	return this
}

Runner.prototype = {
	//	readRunnerData
	readRunnerData: function (runnerData) {
		this.currentState = runnerData.currentState;
		this.inRunModeP = runnerData.inRunModeP;
		this.stopP = runnerData.stopP;
		this.autowaitTimeoutID = runnerData.autowaitTimeoutID;
		this.autowaitSecondsRemaining = runnerData.autowaitSecondsRemaining;
		this.currentStepNumber = runnerData.currentLineNumber;
		this.interactorLines = runnerData.interactorLines;
	},

	//	moveToFirstStep
	moveToFirstStep: function () {	// Set the current step to the first executable step
		this.setCurrentStepNumber(0)
	},

	//	setCurrentStepNumber
	// A 'step' is a command object stored in this.stepList. It has an 'indent' and a 'stepNumber' that matches its position in this.stepList
	// this.setCurrentStepNumber also sets this.currentStep
	setCurrentStepNumber: function (stepNumber) {
		if (this.currentState && this.currentState != this.STATES.DONE) {
			// doStep or doRun can be called by the user at any time.  They will call setCurrentStepNumber.
			// If there is currently an outstanding autowaitTimeoutID, cancel it.

			//  ********** TEMPORARY //
			//this.clearAutowaitTimeout()
			//debug("execEng.setCurrentStepNumber called with currentState = " + this.currentState + " for stepNumber " + stepNumber)
		}
		this.currentStepNumber = stepNumber
		this.currentStep = this.stepList[stepNumber]
		this.currentState = this.STATES.NEW_STEP
		this.call(this.EVENTS.CURRENT_STEP_SET, [this.currentStepNumber])
	},

	//	setCurrentStep
	// A 'step' is a command object stored in this.stepList. It has an 'indent' and a 'stepNumber' that matches its position in this.stepList
	// this.setCurrentStep also sets this.currentStepNumber
	setCurrentStep: function (step) {
		if (this.currentState && this.currentState != this.STATES.DONE) {
			// doStep or doRun can be called by the user at any time.  They will call setCurrentStepNumber.
			// For safety, setCurrentStep behaves the same way as setCurrentStepNumber

			// If there is currently an outstanding autowaitTimeoutID, cancel it.
			//  ********** TEMPORARY //
			//this.clearAutowaitTimeout()
			//debug("execEng.setCurrentStepNumber called with currentState = " + this.currentState + " for stepNumber " + stepNumber)
		}

		this.currentStep = step
		this.currentStepNumber = this.getStepNumberOfStep(step)
		this.currentState = this.STATES.NEW_STEP
		this.call(this.EVENTS.CURRENT_STEP_SET, [this.currentStepNumber])
	},

	//	compileAndRun
	compileAndRun: function (runnerData) {
		this.doRun();
	},

	//////////////////////////////////
	//	initializeStateVariables
	//  (called loadScript in contentScript)
	initializeStateVariables: function (cmd_list, db, currentStepNumber) {
		// currentStepNumber is optional.  If supplied, this is a ReLoad because the script has been edited, so repeatStepData should not be reset

		this.stepList = cmd_list


		//   ******** TEMPORARY
		this.db = null	//db ? db : null

		// Initialize state variables
		this.stopP = false
		this.inRunModeP = false
		this.autowaitSecondsRemaining = null

		if (!currentStepNumber) {
			this.currentState = null
			this.moveToFirstStep()
			this.currentState = null
			this.repeatStepData = {
				currentScratchtableRowNumber: null,
				infiniteLoopP: false,
				terminatedP: false,
				firstIterationP: false
			}
		}
		else this.setCurrentStepNumber(currentStepNumber)
	},

	//	doStop
	doStop: function () {	// Tells Runner to Stop Running 
		this.stopP = true
		stopRunning()
	},

	//	loadScript
	loadScript: function (cmd_list, db, currentStepNumber) {
		// currentStepNumber is optional.  If supplied, this is a ReLoad because the script has been edited, so repeatStepData should not be reset
		this.stepList = cmd_list

		//   ******** TEMPORARY
		this.db = null	//db ? db : null

		// Initialize state variables
		this.stopP = false
		this.inRunModeP = false
		this.autowaitSecondsRemaining = null

		if (!currentStepNumber) {
			this.currentState = null
			this.moveToFirstStep()
			this.currentState = null
			this.repeatStepData = {
				currentScratchtableRowNumber: null,
				infiniteLoopP: false,
				terminatedP: false,
				firstIterationP: false
			}
		}
		else this.setCurrentStepNumber(currentStepNumber)
	},

	/**
	 * Callback on error during step execution.  Pass it on to the error callback we were initialized with
	 */
	_error: function (e) {
		if (Preferences.DO_CONSOLE_DEBUGGING) console.log("sidePanel: " + "_error: uncaught error in execution: " + "/" + e.toString() + '\n')
		this.currentState = this.STATES.ERROR
		this.call(this.EVENTS.ERROR, [this.currentStepNumber, this.cmd, e])
	},

	//	call
	call: function (name, args) {
		this._callback(name, args)
	},

	/**
	 * Call the named callback if it has been specified during initialization.  If not, do nothing.
	 */
	_callback: function (name, args) {
		if (this._cb[name]) {
			this._cb[name].apply(null, args)
		}
	}

}

// *** end of first set of Runner methods


////////////////////////////////////
//		findTargetAndExecuteStep
////////////////////////////////////
//	REPLACED BY sending compileAndExecuteStep to contentScript. 
// It is called by onStep and onRun
//
//		MOVED TO contentScript's runner.js
//
////////////////////////////////////
Runner.prototype.findTargetAndExecuteStep = function () {
	tellContentScript("compileAndExecuteStep", getRunnerData())
}


////////////////////////////////////////
//		stepExecutedCallback
////////////////////////////////////////
// This will be called after any step has been executed
// (What used to be the top half of this method has already been run
// in the contentScript runner.js's version of stepExecutedCallback)
Runner.prototype.stepExecutedCallback = function () {
	console.log("in stepExecutedCallback")
	this.stepBeingExecuted = false;	// Reset the flag
	this.currentState = this.STATES.ADVANCE_STEP

	//	** call Advance Step **	//
	/*	IF step
	if (executedStepAction == commands.ACTIONS.IF) {	// IF step
		var evalStatus = this.currentStep.getValue()	// evaluate() was also called when this If step was executed, so it's probably unnecessary to re-revaluate
		stepAvailableP = this.advanceStep(!evalStatus)
	} else {
		stepAvailableP = this.advanceStep(false)
		//debug("stepExecutedCallback advanced Step. currentStep is now " + this.currentStep.getSlop())
	}
		*/

	let stepAvailableP = this.advanceStep(false)	// << Advance Step

	console.log("advanceStep in stepExecutedCallback returned " + stepAvailableP)

	this.currentState = this.STATES.DONE
	let newStep = this.currentStep
	let newStepAction = newStep.getAction()

	//	inRunModeP is True for Run and False for Step
	if (this.inRunModeP && stepAvailableP) {
		/* IF YOU step or ERROR ...
		if (newStepAction == commands.ACTIONS.YOU) {
			this.call(this.EVENTS.YOU_COMMAND, [this.currentStep, this.findTargetAndExecuteStep])
			return;
		}
		if (newStepAction == commands.ACTIONS.UNEXECUTABLE) {	// parse error
			this.call(this.EVENTS.ERROR, [this.currentStepNumber, newStep, "Parse error: " + newStep.getSlop()])
			return;
		}
			*/

		//	** call findTargetAndExecuteStep	 //
		this.findTargetAndExecuteStep()
	} else {
		runner.doStop()
		if (!stepAvailableP) {	// We've finished executing the script
			console.log("stepExecutedCallback: We've finished executing the script")
			this.call(this.EVENTS.SCRIPT_FINISHED, [])
			this.moveToFirstStep()	// **** Doesn't Work Here ***
		} else {	// There is a step available, but we are not automatically executing it
			console.log("stepExecutedCallback: There is a step available, but we are in Step mode")
			this.call(this.EVENTS.STEPPED, [])

		}
	}
}	// end of stepExecutedCallback


//		executeDialogCommand
// this is a copy of stepExecutedCallback, used only by executeModalCommands when yule handles an event in a dialog box
Runner.prototype.executeDialogCommand = function () {
	//debug("in executeDialogCommand")
	//if (this.currentStep) debug("executeDialogCommand Starting: for executed step " + this.currentStep.getSlop())
	if (!this.components) {
		throw "executeDialogCommand has undefined this.components"
	}
	var stepAvailable
	//this.cleanupAfterStepExecution()	// First, clean up after executing the last step

	var executedStepNumber = this.currentStepNumber
	var executedStep = this.currentStep
	var executedStepAction = executedStep.getAction()

	// Don't do anything if we aren't in the middle of executing a step
	if (this.stepBeingExecuted == false) {
		throw "executeDialogCommand called when this.stepBeingExecuted == false"
		//return;
	}
	this.stepBeingExecuted = false;	// Reset the flag
	this.call(this.EVENTS.STEP_EXECUTED, [this.currentStepNumber, this.currentStep])

	if (executedStepAction == commands.ACTIONS.CLIP) {	// CLIP step
		this.call(this.EVENTS.CLIP_COMMAND, [this.currentStep, this.currentStep.evaluate()])
	}

	this.currentState = this.STATES.ADVANCE_STEP

	//	call ADVANCE STEP	//
	if (executedStepAction == commands.ACTIONS.IF) {	// IF step
		var evalStatus = executedStep.getValue()	// evaluate() was also called when this If step was executed, so it's probably unnecessary to re-revaluate
		stepAvailable = this.advanceStep(!evalStatus)
	} else {
		stepAvailable = this.advanceStep(false)
		//debug("executeDialogCommand advanced Step. currentStep is now " + this.currentStep.getSlop())
	}

	this.currentState = this.STATES.DONE
	var newStep = this.currentStep
	var newStepAction = newStep.getAction()

	//debug("executeDialogCommand: stepAvailable is " + stepAvailable)
	if (this.inRunModeP && stepAvailable) {
		if (newStepAction == commands.ACTIONS.YOU) {
			this.call(this.EVENTS.YOU_COMMAND, [this.currentStep, this.findTargetAndExecuteStep])
			return;
		}
		if (newStepAction == commands.ACTIONS.UNEXECUTABLE) {	// parse error
			this.call(this.EVENTS.ERROR, [this.currentStepNumber, newStep, "Parse error: " + newStep.getSlop()])
			return;
		}

		// Execute the remaining steps of the procedure
		//debug("executeDialogCommand calling findTargetAndExecuteStep for " + newStep.getSlop())

		//////////////////////////////
		// findTargetAndExecuteStep //
		//////////////////////////////
		this.findTargetAndExecuteStep()

		//debug("executeDialogCommand returned from call to findTargetAndExecuteStep for " + newStep.getSlop())
	} else {
		if (!stepAvailable) {	// We've finished executing the script
			debug("executeDialogCommand: We've finished executing the script")
			this.call(this.EVENTS.SCRIPT_FINISHED, [])
			this.moveToFirstStep()
		} else {	// There is a step available, but we are not automatically executing it
			debug("executeDialogCommand: There is a step available, but we are not automatically executing it")
			this.call(this.EVENTS.STEPPED, [])
		}
	}
}	// end of executeDialogCommand

////////////////////////////////////////
//		advanceStep
////////////////////////////////////////
// Finds the next step that is not a comment (or the end of script occurs) and
// ** Sets currentStepNumber (which also sets currentStep)
// Returns true if another step is available for execution
// Handles If, Else, and Repeat blocks
Runner.prototype.advanceStep = function (skipNestedBlockP) {
	var startingStepNumber = this.getCurrentStepNumber()
	var startingStep = this.getCurrentStep()
	var startingStepIndent = this.getCurrentStepIndent()
	var startingStepText = this.getCurrentStepText()
	console.log("advanceStep startingStepNumber is " + startingStepNumber)

	if (this.repeatStepData.terminatedP) { // we just executed a Repeat statement which determined that its Repeat block has already terminated
		var stepNumberOfNextSibling = this.getStepNumberOfNextSibling(startingStepNumber)
		if (stepNumberOfNextSibling != -1) {
			this.setCurrentStepNumber(stepNumberOfNextSibling)					// ** CurrentStep = the next sibling after the Repeat statement **
			if ((this.getCurrentStepText().search(/^\s*repeat\b/i) != -1)) { // advanced by Step or Run from a step above this Repeat step, so when this step executes, it will be the first iteration of this loop
				this.repeatStepData.firstIterationP = true
			}
			//this.notifyEventListeners('advancestep')
			return true
		} else {
			//logCoscripterEvent("final step was executed")
			//this.notifyEventListeners('doneexecuting')	// fire "finish execute" event
			return false
		}
	}

	// Find the next step to execute
	var nextStepNumber = startingStepNumber
	var nextStep = startingStep
	var nextStepIndent = startingStepIndent
	var nextStepText = startingStepText

	while (nextStepNumber = this.getNextNonCommentStepNumber(nextStepNumber)) {
		nextStep = this.getStepFromStepNumber(nextStepNumber)
		nextStepIndent = this.getStepIndent(nextStep)
		nextStepText = this.getStepText(nextStep)

		// Handle IF and ELSE blocks
		// If we're skipping a nested block (e.g. an IF that failed) and this step is indented more than the starting step, keep going
		if (skipNestedBlockP && nextStepIndent > startingStepIndent) {
			continue;
		}
		// The previous IF block was skipped, so execute this ELSE block
		if (skipNestedBlockP && nextStepIndent == startingStepIndent && nextStepText.search(/\s*else\b/i) != -1) {
			skipNestedBlockP = false
			continue;
		}
		//if the previous clause didn't step over this "else" statement, its preceding IF block was executed, so skip this ELSE block
		if (nextStepText && nextStepText.search(/\s*else\b/i) != -1) {
			skipNestedBlockP = true
			startingStepIndent = nextStepIndent
			continue;
		}

		//	The normal case
		// ** The Potential nextCurrentStep is set HERE **
		if (!this.isStepCommentP(nextStep)) {
			break;
		}
	}

	// We're about to set this.currentStep to nextStep
	// But there are two special cases: 
	// 1) We just executed the last step in the script 
	// 2) We just executed the last step in a Repeat block

	// 1) If we just executed the last step in the script, return false. 
	//    However, check whether the end of the script is also the end of a Repeat block. If so, set CurrentStep to the Repeat statement. 
	if (!nextStepNumber) {
		//We didn't find any step to execute past startingStep, so we are at the end of the script.
		//nextStep == null can occur because pI.hasCurrentStepNext() fails when: startingStep is the last step of the script; skipping over an If that failed; skipping over an Else at the end of the script; skipping over comments at the end of the script

		//	Did we just complete an iteration of a repeat block that extends to the end of the script?
		/* To find a repeat block that ends at the end of the script, 
		  go back from startingStep until you get to a step with indent = 1.
		   If any step encountered on the way is a repeat, it is a repeat block that ends at the end of the script.
		   Given the firstStepNumberOfRepeatBlock, how do we find the lastStepNumberOfRepeatBlock? We might as well use the end of the script as the last step,
		  since at worst we will include some irrelevant comments.
		*/
		var firstStepNumberOfRepeatBlock = this.getStepNumberOfRepeatStatementContainingStepNumber(startingStepNumber)
		if (firstStepNumberOfRepeatBlock != -1) {	// the repeat block ends with the last step of the script
			this.repeatStepData.firstIterationP = false
			this.setCurrentStepNumber(firstStepNumberOfRepeatBlock)				// ** CurrentStep = Repeat statement **
		} else {
			//logCoscripterEvent("final step was executed")
			//this.notifyEventListeners('doneexecuting')	// fire "finish execute" event
			//this.call(this.EVENTS.SCRIPT_FINISHED, [])
			//this.moveToFirstStep()
			return false
		}
	} else {
		// 2) If we just executed the last step in a Repeat block,
		//    set CurrentStep to the Repeat statement. When the Repeat statement executes, it will determine whether this was the last iteration.
		var currentStepMovedToRepeatStatementP = false
		var stepNumberOfPreviousSibling = this.getStepNumberOfPreviousSibling(this.getStepNumberOfStep(nextStep))
		if (stepNumberOfPreviousSibling != -1) {
			var siblingStepText = this.getStepText(this.getStepFromStepNumber(stepNumberOfPreviousSibling))
			if (siblingStepText.search(/^\s*repeat\b/i) != -1) {	// we just completed an iteration of a repeat block
				currentStepMovedToRepeatStatementP = true
				this.repeatStepData.firstIterationP = false
				// ** CurrentStep = Repeat statement **
				this.setCurrentStepNumber(stepNumberOfPreviousSibling)
			}
		}
		if (!currentStepMovedToRepeatStatementP) {	// the normal case
			// ** Set CurrentStep to  nextStep **
			this.setCurrentStep(nextStep)
			if ((this.getStepText(nextStep).search(/^\s*repeat\b/i) != -1)) {
				// advanced by Step or Run from a step above this Repeat step, so when this step executes, it will be the first iteration of this loop
				this.repeatStepData.firstIterationP = true
			}
		}
	}
	procedureInteractor.setCurrentLineNumber(this.currentStepNumber)
	procedureInteractor.markCurrentLine()
	return true
}	// end of advanceStep


/////////////////////////////////
//		findTargetOrWait
////////////////////////////////
/**
 * Called by findTargetAndExecuteStep
 * Returns the target, or false if the target was not found.
 * If findTarget() does not find the target, then as long as we aren't giving up because AUTOWAIT_PERIOD seconds have passed, 
 * 		we set up a timer on the mainChromeWindow to call this.findTargetAndExecuteStep() again after 1 second
 * Changed Oct'11 so that the autowait is set to a large number for all cases except for "if there is a" commands
 */
Runner.prototype.findTargetOrWait = function () {
	//debug('findTargetOrWait: Looking for target on page... ')
	try {
		// ****** TEMPORARY WORK HERE  ****
		// mainChromeWindow doesn't have a .setTimeout, and this is no way to get the contentScript or sidePanel, so lots needs to be changed here.
		var mainChromeWindow = execEnv.getMainBrowserWindow()
		var autowaitWindow = mainChromeWindow	//mainChromeWindow.setTimeout ? mainChromeWindow : mainChromeWindow.contentWindow

		var cmd = this.currentStep
		var targetElement = cmd.findTarget()
		if (targetElement != null) {
			//debug("findTargetOrWait: found target: " + cmd.targetElement.toString())
			this.currentState = this.STATES.FOUND_TARGET
			return targetElement
		}

		//debug('findTargetOrWait: findTarget did not find a target')
		if (!this.inRunModeP) {	// We're STEPping but the target wasn't found
			this.currentState = this.STATES.ERROR
			this.call(this.EVENTS.ERROR, [this.currentStepNumber, cmd, "target not found: " + cmd.targetSpec.toSlop()])
			return false
		}

		if (this.autowaitSecondsRemaining == null) {	// first time autowaiting
			//debug('findTargetOrWait: first time autowaiting')
			this.autowaitSecondsRemaining = AUTOWAIT_PERIOD // wait AUTOWAIT_PERIOD seconds before giving up
		}
		else if (this.autowaitSecondsRemaining > 0) {	// We're in the middle of an autowait but we still haven't found it
			this.autowaitSecondsRemaining = this.autowaitSecondsRemaining - 1
			//debug("findTargetOrWait: " + this.autowaitSecondsRemaining + " seconds remaining")
		}
		else {	// We waited, but the target never showed up
			debug('findTargetOrWait: We waited, but the target never showed up')
			this.autowaitSecondsRemaining = null
			// Invoke the error callback to notify interested parties that this step failed to execute				
			if (cmd.getAction() == commands.ACTIONS.ASSERT) {
				if (!cmd.canExecute()) {
					this.currentState = this.STATES.ERROR
					this.call(this.EVENTS.ERROR, [this.currentStepNumber, cmd, "Assertion Failed: " + cmd.toSlop()])
				}
				else {
					this.currentState = this.STATES.FOUND_TARGET
					return true	// this must be for "Assert there is not ..."  (AC)
				}
			}
			else {
				this.currentState = this.STATES.ERROR
				this.call(this.EVENTS.ERROR, [this.currentStepNumber, cmd, "Step #" + this.currentStepNumber + ". Target not found after waiting " + AUTOWAIT_PERIOD + " seconds: " + cmd.targetSpec.toSlop()])
			}
			return false
		}

		// We've updated autowaitSecondsRemaining
		// Try again in a second
		var _this = this
		//debug("findTargetOrWait: calling setTimeout with " +  this.autowaitSecondsRemaining + " seconds remaining for " + cmd.toSlop())
		this.currentState = this.STATES.WAITING_FOR_TARGET
		this.autowaitTimeoutID = autowaitWindow.setTimeout(function () {
			//debug("executing autowait callback of findTargetAndExecuteStep with " +  this.autowaitSecondsRemaining + " seconds remaining for " + cmd.toSlop())
			_this.findTargetAndExecuteStep()
			//debug("finished autowait callback of findTargetAndExecuteStep with " +  this.autowaitSecondsRemaining + " seconds remaining for " + cmd.toSlop())
		}, 1000)
		//debug("findTargetOrWait: called setTimeout. autowaitTimeoutID is " + this.autowaitTimeoutID.toString())
		return false

	} catch (e) {
		debug("findTargetOrWait: " + "/" + e.toString() + '\n')
	}
}	// end of findTargetOrWait

Runner.prototype.clearAutowaitTimeout = function () {
	this.autowaitSecondsRemaining = null
	var mainChromeWindow = execEnv.getMainBrowserWindow()
	var autowaitWindow = mainChromeWindow.setTimeout ? mainChromeWindow : mainChromeWindow.contentWindow
	if (this.autowaitTimeoutID != null) {
		//debug("clearAutowaitTimeout: autowaitTimeoutID is " + this.autowaitTimeoutID.toString())
		autowaitWindow.clearTimeout(this.autowaitTimeoutID)
		this.autowaitTimeoutID = null
	}
	else {
		//debug("clearAutowaitTimeout: autowaitTimeoutID is NULL")
	}
}

/////////////////////////////////
//		utility methods
////////////////////////////////
Runner.prototype.callStepExecutedCallback = function () {
	execEnv.callThenDoThis(this.stepExecutedCallback)
}

Runner.prototype.isStepCommentP = function (step) {
	return (step.getIndent() == 0)
}



Runner.prototype.getCurrentStepNumber = function () {
	return this.currentStepNumber
}

Runner.prototype.getCurrentStep = function () {
	return this.currentStep
}

Runner.prototype.getCurrentStepIndent = function () {
	return this.currentStep.getIndent()
}

Runner.prototype.getCurrentStepText = function () {
	return this.currentStep.slop
}



Runner.prototype.getStepFromStepNumber = function (stepNumber) {
	return this.stepList[stepNumber]
}

Runner.prototype.getStepNumberOfStep = function (step) {
	return step.lineNumber
}

Runner.prototype.getStepIndent = function (step) {
	return step.getIndent()
}

Runner.prototype.getStepIndentFromStepNumber = function (stepNumber) {
	var step = this.getStepFromStepNumber(stepNumber)
	return step.getIndent()
}

Runner.prototype.getStepText = function (step) {
	return step.slop
}



// Used when 'repeat' changes a row#
Runner.prototype.replaceStepText = function (stepNumber, text) {
	var oldStep = this.getStepFromStepNumber(stepNumber)
	var indent = oldStep.getIndent()
	var textParser = new parser.Parser(text)
	var step = textParser.parse()
	step.setIndent(indent)
	step.setLineNumber(stepNumber)
	this.stepList[stepNumber] = step
	this.call(this.EVENTS.SLOP_CHANGED, [stepNumber, step, text])
}



Runner.prototype.getNextNonCommentStepNumber = function (stepNumber) {
	for (var i = stepNumber + 1; i < this.stepList.length; i++) {
		var nextStep = this.getStepFromStepNumber(i)
		if (!this.isStepCommentP(nextStep)) return i
	}
	return false
}

Runner.prototype.getStepNumberOfPreviousSibling = function (currentStepNumber) {
	// Step back until you find a step at this indentation level
	// Abort if you encounter a step that is indented less.
	// Return its stepNumber.
	var currentIndent = this.getStepIndentFromStepNumber(currentStepNumber)
	for (var stepNumber = currentStepNumber - 1; stepNumber >= 0; stepNumber--) {
		var stepIndent = this.getStepIndentFromStepNumber(stepNumber)
		if (stepIndent == 0) continue;	// ignore comments
		if (stepIndent == currentIndent) return stepNumber
		if (stepIndent < currentIndent) return -1
	}
	return -1
}

Runner.prototype.getStepNumberOfNextSibling = function (currentStepNumber) {
	// Step forward until you find a step at this indentation level
	// Abort if you encounter a step that is indented less.
	// Return its stepNumber.
	var currentIndent = this.getStepIndentFromStepNumber(currentStepNumber)
	for (var stepNumber = currentStepNumber + 1; true; stepNumber++) {
		var step = this.getStepFromStepNumber(stepNumber)
		if (!step) return -1
		var stepIndent = this.getStepIndentFromStepNumber(stepNumber)
		if (stepIndent == 0) continue;	// ignore comments
		if (stepIndent == currentIndent) return stepNumber
		if (stepIndent < currentIndent) return -1
	}
	return -1
}

// Is containedStepNumber contained in a repeat block? If so, return the stepNumber of the first step of the repeat block. Else, return -1
Runner.prototype.getStepNumberOfRepeatStatementContainingStepNumber = function (containedStepNumber) {
	// Go back from containedStepNumber until you get to a step with indent = 1.
	//If any step encountered on the way is a repeat, it is a repeat block that contains this step.
	var stepNumberOfRepeatStatement = -1
	for (var stepNumber = containedStepNumber - 1; stepNumber >= 0; stepNumber--) {
		var step = this.getStepFromStepNumber(stepNumber)
		var stepText = this.getStepText(step)
		var stepIndent = this.getStepIndentFromStepNumber(stepNumber)
		if (stepIndent == 0) continue;
		if (stepText.search(/\s*repeat\b/i) != -1) return stepNumber
		if (stepIndent == 1) return -1
	}
	return -1
}

Runner.prototype.getLastStepNumberInThisRepeatBlock = function (stepNumberOfRepeatStatement) {
	// Go forward until you find a step at this indentation level or less, or the end of the script
	// the step before that is the last step of this repeat block
	if (!stepNumberOfRepeatStatement) stepNumberOfRepeatStatement = this.currentStepNumber // Assume this.getCurrentStep() is a Repeat step
	var repeatIndent = this.getStepIndentFromStepNumber(stepNumberOfRepeatStatement)
	for (var stepNumber = stepNumberOfRepeatStatement + 1; true; stepNumber++) {
		var step = this.getStepFromStepNumber(stepNumber)
		if (!step) return stepNumber - 1
		var stepIndent = this.getStepIndentFromStepNumber(stepNumber)
		if (stepIndent == 0) continue;	// ignore comments
		if (stepIndent <= repeatIndent) return stepNumber - 1
	}
}

Runner.prototype.setInfiniteLoopP = function () {
	// Assumes this.getCurrentStep() is a Repeat step
	// If there are no scratchtable references, this is an infinite loop	
	// look in the current Repeat block for a row reference
	var firstStepNumberOfRepeatBlock = this.currentStepNumber
	var lastStepNumberOfRepeatBlock = this.getLastStepNumberInThisRepeatBlock(firstStepNumberOfRepeatBlock)
	for (var stepNumber = firstStepNumberOfRepeatBlock; stepNumber <= lastStepNumberOfRepeatBlock; stepNumber++) {
		var step = this.getStepFromStepNumber(stepNumber)
		var stepText = this.getStepText(step)
		if (stepText.indexOf("scratchtable") != -1 || stepText.indexOf("scratchspace") != -1) {
			this.repeatStepData.infiniteLoopP = false
			return false
		}
	}
	this.repeatStepData.infiniteLoopP = true
	return true
}

Runner.prototype.updateScratchtableRowNumberReferences = function (newScratchtableRowNumber) {
	// called by RepeatStep's execute() when the currentStep is a Repeat step
	// updates scratchtableRowNumber references in all steps from firstStepNumberOfRepeatBlock to lastStepNumberOfRepeatBlock
	var firstStepNumberOfRepeatBlock = this.currentStepNumber
	var lastStepNumberOfRepeatBlock = this.getLastStepNumberInThisRepeatBlock(firstStepNumberOfRepeatBlock)
	for (var stepNumber = firstStepNumberOfRepeatBlock; stepNumber <= lastStepNumberOfRepeatBlock; stepNumber++) {
		var step = this.getStepFromStepNumber(stepNumber)
		var stepText = this.getStepText(step)
		if (stepText.indexOf("scratchtable") != -1 || stepText.indexOf("scratchspace") != -1) {
			// a step with a scratchtable reference needs to be modified if it uses a literal to reference its rowNumber
			var regexp = /(\brow\b\s*)(\d+)/gi	// finds digits following "row".  Can change this later to allow variableValues
			var matchResult = null
			while ((matchResult = regexp.exec(stepText)) != null) {	// iterate because there might be multiple row references in the step
				var rowNumberString = matchResult[2]
				var startIndex = matchResult.index + matchResult[1].length
				var endIndex = startIndex + matchResult[2].length
				var stepCurrentScratchtableRowNumber = Number(rowNumberString)	// for debugging; not used
				stepText = stepText.substring(0, startIndex) + newScratchtableRowNumber.toString() + stepText.substring(endIndex)
			}
			this.replaceStepText(stepNumber, stepText)
		}	// end of if the step contains a scratchtable reference
	}	// end of For every step in the Repeat block
	this.setCurrentStepNumber(firstStepNumberOfRepeatBlock)
}


///////////////////////////////
//		event listeners
///////////////////////////////
// These are real system events
// We just create our own 'events' and have a notifyEventListeners method
Runner.prototype.eventTypes = {
	'advancestep': [],
	'previewcurrentstep': [],
	'doneexecuting': []
}

/**
 * Register a listener on the specified event.  The list of events is
 * specified by Runner.EVENTS
 */
Runner.prototype.setListener = function (eventName, cb) {
	this._cb[eventName] = cb
}

/**
 * Remove the listener on the specified event.  If there was no
 * listener for that event, nothing is done.
 */
Runner.prototype.removeListener = function (eventName) {
	this._cb[eventname] = null
}

Runner.prototype.addEventListener = function (topic, callback) {
	if (this.eventTypes[topic] !== null) {
		this._addEventListener(this.eventTypes[topic], callback)
	}
}

Runner.prototype.removeEventListener = function (topic, callback) {
	if (this.eventTypes[topic] !== null) {
		this._removeEventListener(this.eventTypes[topic], callback)
	}
}

Runner.prototype.notifyEventListeners = function (topic) {
	if (this.eventTypes[topic] !== null) {
		for (var j = 0; j < this.eventTypes[topic].length; j++) {
			try {
				var event = { topic: topic, currentStep: this.currentStep }
				this.eventTypes[topic][j](event)
			} catch (e) {
				this._removeEventListener(this.eventTypes[topic], this.eventTypes[topic][j])
			}
		}
	}
}

Runner.prototype.containsEventListener = function (topic, callback) {
	if (this.eventTypes[topic] !== null) {
		return (this._indexOfEventListener(this.eventTypes[topic], callback) != -1)
	}
	return false
}

Runner.prototype._indexOfEventListener = function (listeners, callback) {
	var i = 0
	for (i = 0; i < listeners.length; i++) {
		if (listeners[i] === callback) {
			return i
		}
	}
	return -1
}

Runner.prototype._addEventListener = function (listeners, callback) {
	if (this._indexOfEventListener(listeners, callback) == -1) {
		listeners.push(callback)
	}
}

Runner.prototype._removeEventListener = function (listeners, callback) {
	var index = this._indexOfEventListener(listeners, callback)
	if (index != -1) {
		var removed = listeners.splice(index, 1)
	}
}

var runner = new Runner();
