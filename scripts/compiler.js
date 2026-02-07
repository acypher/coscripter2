// Now loaded as a contentScript
// last line is
// var compiler = new CoscripterCompiler();

///////////////////////////////////////////////// 
//		COMPILER
//
//	CompilerException
//////////////////////////////////////////////////////////////////////

function getCoscripterCompiler(){
	return CoscripterCompiler
}

function CoscripterCompiler(){
    return this
}

CoscripterCompiler.prototype = {
	compile : function(steps){
		var parserComponent = getParserComponent();
		var commandComponent = commands;
		var parserErrorP = false
		var cmd;
		var cmds = [] ;
		for(var i=0;i<steps.length;i++){
			// pre-process steps
			var ret = this.getSlop(steps[i]);
			var indent = ret[0];
			var slop = ret[1];
			debug("compile is compiling with i = " + i + " and indent/slop is " + indent + '/' + slop);
			if (indent != 0 && slop !== null) {
				slop = this.cleanSlop(slop);
				try {
					var parser = new parserComponent.Parser(slop);
					cmd = parser.parse();
				} catch (e) {
					//throw new CompilerException("Parsing Error: can not parse on line " + (i+1) + ": " + slop, i+1, slop);
					//throw new CompilerException("Error on Line " + (i+1) + ": Parsing Error - can not parse : " + slop, i+1, slop);
					parserErrorP = true
					cmd = new commandComponent.createUnexecutableFromSlop(ret[1], execEnv)
				}
			}
			else if (indent == 0) {
				cmd = new commandComponent.createCommentFromSlop(ret[1], execEnv)
			}
			debug("compile is setting indent")
			cmd.setIndent(indent);
			cmd.setLineNumber(i)
			cmds.push(cmd);
		}
		debug("compile is returning")
		return cmds;
	},

	cleanSlop : function(slop) {
		// Remove extra white spaces
		slop = Utils.trim(slop);
		// Replace left and right quotation marks with double quotes
		slop = slop.replace(new RegExp(unescape("[%u201C%u201D]"), "g"), '"');
		// Replace \u2013 with -
		slop = slop.replace(new RegExp("\u2013", "g"), "-");
		// Replace \n with RETURN
		slop = slop.replace(new RegExp("\\\\n", "g"), "\n");
		return slop;
	},
	
	getSlop : function(step) {
		var indent = 0;
		if (step.substring(0, 1) == "*") {
			// Remove initial *'s
			var stars = step.match(/^(\*+) /)[1];
			indent = stars.length;
			step = step.replace(/^\*+ /, "");
			return [indent, step];
		} else {
			return [0, step];
		}
	},
};

//	CompilerException
function CompilerException(msg, lineno, code){
    this.msg = msg;
	this.lineno = lineno;
	this.code = code;
}

CompilerException.prototype.toString = function(){
    return this.msg;
};



var compiler = new CoscripterCompiler();
//console.log("compiler.js file loaded")
