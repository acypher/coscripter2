
var recordingP = false;
var listenersAttachedP = false;

/* allenVar test showed that 
// if cmd is a GoTo: 
// once the new page is loaded into the (same) (old) window,
// then at this point --before the commands below are executed during loading--
// allenVar is still declared (because of hoisting??) but is undefined
// (and bobVar is declared but undefined)
var allenVar = 0;
var bobVar;
*/

//  ******TEMPORARY !!
function logTabs(windowInfo) {
    for (const tabInfo of windowInfo.tabs) {
        console.log(tabInfo.url);
    }
}

function onError(error) {
    console.error(`Error: ${error}`);
}

window.onload = function () {
    console.log(document.title + " is sending 'goto content page loaded' from contentScript to sidePanel")
    browser.runtime.sendMessage({
        action: 'goto content page loaded',
        title: document.title
    })
}

browser.runtime.onMessage.addListener(
    function (request, sender, sendResponse) {
        console.log("contentScript received message '" + request.message + "'")
        if (request.message === "startRecording") {
            // Attach listeners for all User Events
            if (!listenersAttachedP) {
                attachListeners()
                listenersAttachedP = true
            }
            recordingP = true;
            console.log("contentScript started recording")
        }
        else if (request.message === "stopRecording") {
            tryThis();
            recordingP = false;
            console.log("contentScript stopped recording")
        }
        else if (request.message === "compileAndExecuteStep") {
            runner.compileAndExecuteStep(request.arg);
        }
        else if (request.message === "doStopRunning") {
            runner.doStop();
        }
    }
);

//  ** TEMPORARY ** for testing
function tryThis() {
    console.log("contentScript tryThis")
    // for example, try this command:
    console.log("browser.extension.ViewType = " + browser.extension.ViewType)
}


///////////////////////////////////////////
// attachListeners to all User Events
function attachListeners() {
    for (let index = 0; index < allUserEventTypes.length; index++) {
        const event = allUserEventTypes[index];
        attachListener(event)
    }
}

function attachListener(event) {
    window.addEventListener(event, recordUserEvent);
}



///////////////////////////////////////////
// recordUserEvent
// generateCommand is a contentScript, so it has access to the real, full, event,
// SO I am going to try to use the real event all the way 
//until I send the cmdObject to the sidePanel for recording (and later execution)
// and then I don't need any of the below???
var userEvent

function recordUserEvent(evt) {
    if (!recordingP) return;
    //userEvent = new userEventTypeToClass[evt.type](evt)
    //evt.userEvent = userEvent;
    console.log("received a new user event of type " + evt.type)
    commandGenerator.generateCommand(evt)
}

function getXPath(event) {
    let target = this;
    let xpath = ""
    let document = window.document

    xPathResult = document.evaluate(xpath, document, null, 5, null)
    // xPathResult and nodes are the same object of type XPathResult
    let resultAsArray = []
    matchingNode = xPathResult.iterateNext()
    while (matchingNode) {
        resultAsArray.push(matchingNode)
        matchingNode = xPathResult.iterateNext()
    }
    console.log("getXPath is done")

}

//************* UserEvent Classes *************************************
var allUserEventTypes = []  // All of the types of user events that we will record
var userEventTypeToClass = []

class UserEvent {
    constructor(evt) {
        // get the event target object from event object //
        if (evt != null) { // this block is ONLY for DOM events 
            this.target = {};
            var eventTarget = evt.target
            // Dialog boxes set target to the dialog box.  Need to use the originalTarget (AC)
            // contextualMenu right-click has target.nodeName = "menuitem"
            if (evt.target.nodeName == "dialog")
                eventTarget = evt.originalTarget;
            //  ****** revisit all of this, now that UserEvent is in contentScript  *********************
            ////////////// define new target properties  ///////////////////
            // html, docViewSelection, docViewComputedStyle  //////////////
            // since sendMessage cannot send circular objects
            // the ownerDocument of a click event 
            //is **the page that was clicked**, not the target page
            if (eventTarget.ownerDocument) {
                let doc = eventTarget.ownerDocument;
                this.target.html = doc.body.innerHTML;
                this.URL = doc.URL;
                if (doc.defaultView.getSelection()) this.target.docViewSelection = doc.defaultView.getSelection()
                if (doc.defaultView.getComputedStyle) this.target.docViewComputedStyle = doc.defaultView.getComputedStyle(eventTarget, null);
            }
            else if (eventTarget.nodeType == 9) // document node
                this.URL = this.target.URL;
        }
        // Set the timestamp at Event creation
        // Date().getTime() - returns Linux epoch timestamp
        // evt.timeStamp returns a smaller number, and returns 0 for mutation events
        this.timestamp = new Date().getTime();
    }
}

// ============================================================
// PointerUserEvent Base Class
// ============================================================
class PointerUserEvent extends UserEvent {
    constructor(evt) {
        super(evt);

        this.x = evt.clientX;
        this.y = evt.clientY;
        var macP = false;
        if (evt.view && evt.view.navigator) {
            var platform = evt.view.navigator.platform;
            if (platform.indexOf("Mac") != -1) macP = true;
        }
        this.controlKeyDown = macP ? evt.metaKey : evt.ctrlKey; // indicates whether the control key was down
        this.shiftKeyDown = evt.shiftKey; // indicates whether the shift key was down
        this.altKeyDown = evt.altKey; // indicates whether the alt / option key was down

        // target info
        this.target.nodeName = evt.target.nodeName
        this.target.innerText = ('innerText' in evt.target) ? evt.target.innerText : "";
        //this.target.ownerDocument = evt.target.ownerDocument
        ///////////// ToDo find all properties of evt.target.ownerDocument that are needed by service-worker (e.g. commmand-generator)  //////////////////
    }
    setCoordinates(x, y) {
        this.x = x;
        this.y = y;
    }
    getCoordinates() {
        return { x: this.x, y: this.y };
    }
    getControlKeyDown() {
        return this.controlKeyDown;
    }
}

// ============================================================
// ClickUserEvent
// ============================================================
class ClickUserEvent extends PointerUserEvent {
    constructor(evt) {
        super(evt);
        this.type = "click";
    }
}
allUserEventTypes.push("click")
userEventTypeToClass.click = ClickUserEvent;

// ============================================================
// KeyDown Event
// ============================================================

var KEY_DOWN_EVENT = "keydown";

//JSInheritance.extend(KeyDownEvent, Event);

function KeyDownEvent(evt) {
    KeyDownEvent.baseConstructor.call(this, evt);
    this.type = KEY_DOWN_EVENT;
}

//JSInheritance.extend(KeyDownEventDescriptor, EventDescriptor);
function KeyDownEventDescriptor(recorder) {
    KeyDownEventDescriptor.baseConstructor.call(this, recorder, KeyDownEvent, KEY_DOWN_EVENT);
}

// ============================================================
// Input Event
// ============================================================

var INPUT_EVENT = "input";
// Inherits from UIEvent
class InputUserEvent extends UserEvent {
    constructor(evt) {
        super(evt);
        this.type = "click";
    }
}
allUserEventTypes.push(INPUT_EVENT)
userEventTypeToClass[INPUT_EVENT] = InputUserEvent;






console.log("contentScript file loaded")
