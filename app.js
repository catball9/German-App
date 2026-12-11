var urlPrefix = "";
if (document.domain == "localhost") {
  urlPrefix = "http://localhost/german.net/public/";
}

function initModalTexts() {

	console.log("Initializing modal texts");

	// Fill text content from texto keys
	$('[data-texto]').each(function() {
		var key = $(this).attr('data-texto');
		if (texto[key] !== undefined) $(this).html(texto[key]);
		if (texto[key] === undefined) $(this).html( "<i>" + key + "</i>" );
	});
	// Fill input placeholders from texto keys
	$('[data-texto-placeholder]').each(function() {
		var key = $(this).attr('data-texto-placeholder');
		if (texto[key] !== undefined) $(this).attr('placeholder', texto[key]);
		if (texto[key] === undefined) $(this).attr('placeholder', "<i>" + key + "</i>");
	});
	// Switch links (contain inline anchors)
	$('#modal-login .modal__switch').html(texto.JS_MODAL_NO_ACCOUNT + ' <a href="#" onclick="switchPanel(\'signup\'); return false;">' + texto.JS_MODAL_SIGNUP_LINK + '</a>');
	$('#modal-signup .modal__switch').html(texto.JS_MODAL_HAVE_ACCOUNT + ' <a href="#" onclick="switchPanel(\'login\'); return false;">' + texto.JS_MODAL_LOGIN_LINK + '</a>');
	$('#modal-forgotpassword .modal__switch').html('<a href="#" onclick="switchPanel(\'login\'); return false;">&larr; ' + texto.JS_MODAL_BACK_TO_LOGIN + '</a>');
}

$(function () {
	console.log("Hello to German Group 03.06.2024");

	initModalTexts();

	/////////////////////////////////
	// GERMAN UMLAUT INPUT HELPER start
	/////////////////////////////////

	// Track the currently active input field
	var activeInputField = null;
	var $umlautTooltip = null;
	var hideTooltipTimeout = null;

	// Function to insert character at cursor position
	function insertAtCursor(input, textToInsert) {
		if (input.selectionStart || input.selectionStart === 0) {
			var startPos = input.selectionStart;
			var endPos = input.selectionEnd;
			var scrollTop = input.scrollTop;

			input.value = input.value.substring(0, startPos) + textToInsert + input.value.substring(endPos, input.value.length);
			input.selectionStart = startPos + textToInsert.length;
			input.selectionEnd = startPos + textToInsert.length;
			input.scrollTop = scrollTop;
		} else {
			input.value += textToInsert;
		}

		// Trigger any existing change handlers
		$(input).trigger('change');
	}

	// Function to position and show tooltip above input field
	function showUmlautTooltip($input) {
		if (!$umlautTooltip) return;

		// Clear any pending hide timeout
		if (hideTooltipTimeout) {
			clearTimeout(hideTooltipTimeout);
			hideTooltipTimeout = null;
		}

		var inputOffset = $input.offset();
		var inputWidth = $input.outerWidth();
		var tooltipWidth = $umlautTooltip.outerWidth();
		var tooltipHeight = $umlautTooltip.outerHeight();

		// Center tooltip above the input field
		var left = inputOffset.left + (inputWidth / 2) - (tooltipWidth / 2);
		var top = inputOffset.top - tooltipHeight - 10;

		// Ensure tooltip stays within viewport
		var scrollTop = $(window).scrollTop();
		var viewportWidth = $(window).width();

		if (left < 10) left = 10;
		if (left + tooltipWidth > viewportWidth - 10) {
			left = viewportWidth - tooltipWidth - 10;
		}

		$umlautTooltip.css({
			left: left + 'px',
			top: top + 'px',
			display: 'block'
		});
	}

	// Function to hide tooltip with delay
	function hideUmlautTooltip() {
		// Clear any existing timeout
		if (hideTooltipTimeout) {
			clearTimeout(hideTooltipTimeout);
		}

		// Set a new timeout to hide the tooltip
		hideTooltipTimeout = setTimeout(function() {
			// Only hide if not hovering over tooltip and no exercise field has focus
			if (!$umlautTooltip.is(':hover') && !$('.exercise-questions input.blank:focus').length) {
				$umlautTooltip.hide();
				activeInputField = null;
			}
		}, 100);
	}

	// Initialize umlaut helper if exercise text fields exist
	if ($('.exercise-questions input.blank').length > 0) {

		// Create the umlaut tooltip HTML
		var umlautTooltipHTML = '<div class="umlaut-helper-tooltip">' +
			'<a href="#" class="character_button2 insert-umlaut" data-char="ä">ä</a>' +
			'<a href="#" class="character_button2 insert-umlaut" data-char="ö">ö</a>' +
			'<a href="#" class="character_button2 insert-umlaut" data-char="ü">ü</a>' +
			'<a href="#" class="character_button2 insert-umlaut" data-char="ß">ß</a>' +
			'</div>';

		// Append tooltip to body
		$('body').append(umlautTooltipHTML);
		$umlautTooltip = $('.umlaut-helper-tooltip');

		// Show tooltip when input field is focused
		$(document).on('focus', '.exercise-questions input.blank', function() {
			activeInputField = this;
			showUmlautTooltip($(this));
		});

		// Hide tooltip when input field loses focus
		$(document).on('blur', '.exercise-questions input.blank', function() {
			hideUmlautTooltip();
		});

		// Prevent mousedown on tooltip from causing blur on input field
		$umlautTooltip.on('mousedown', function(e) {
			e.preventDefault();
		});

		// Keep tooltip visible when hovering over it
		$umlautTooltip.on('mouseenter', function() {
			if (hideTooltipTimeout) {
				clearTimeout(hideTooltipTimeout);
				hideTooltipTimeout = null;
			}
		});

		$umlautTooltip.on('mouseleave', function() {
			hideUmlautTooltip();
		});

		// Handle umlaut button clicks
		$(document).on('click', '.insert-umlaut', function(e) {
			e.preventDefault();

			var charToInsert = $(this).attr('data-char');

			if (activeInputField) {
				insertAtCursor(activeInputField, charToInsert);
				// Keep focus on the input field
				$(activeInputField).focus();
			}
		});

		// Reposition tooltip on window resize or scroll
		$(window).on('resize scroll', function() {
			if ($umlautTooltip && $umlautTooltip.is(':visible') && activeInputField) {
				showUmlautTooltip($(activeInputField));
			}
		});
	}

	/////////////////////////////////
	// GERMAN UMLAUT INPUT HELPER end
	/////////////////////////////////

	const versions = {
		"en" : "german.net",
		"de" : "deutschkurs.de",
		"fr" : "allemand.org",
		"es" : "aleman.org",
		"pl" : "niemiecki.net",
		"pt" : "alemao.org",
		"cs" : "nemcina.net",
		"nl" : "duits.net",
		"it" : "tedesco.net"
	}

	function capitalizeFirstLetter(string) {
		return string.charAt(0).toUpperCase() + string.slice(1);
	}

	function openLegacyModal( modalCode ) {

		$(".modal:not(.fixed-modal)").remove();

		$( modalCode ).insertAfter( "#header" );

		if ($(window).width() < 600) {

			$(".modal-content").css({"position": "fixed", "width" : "100vw", "height" : "100vh", "max-width" : "none", "z-index" : "12", "border-radius" : "0px", "box-sizing" : "border-box", "overflow" : "hidden scroll", "transform" : "translate3d(0px, 0px, 0px)", "inset" : "0px", "margin" : "0px"});
			$(".modal-body").css({"max-width": "380px", "margin" : "0 auto"});
			$("body").css({"overflow": "hidden"});

			if ($(window).height() > 480) {
				$(".modal-body").css({"padding-top": "10%"});
			}
		}
		else {

			//If modal-content is smaller than window height - 40px, center it vertically
			var modalContentHeight = $(".modal-content").outerHeight();
			if (modalContentHeight + 40 < $(window).height()) {
				modalTopPosition = ( $(window).height() - modalContentHeight ) / 2;
			}
			else {
				modalTopPosition = 5;
			}

			$(".modal-content").css("margin-top", modalTopPosition + "px");
		}
	}

	//German Group Only
	$(document).on('click', '.show-versions', function() {

		var codeVersions = "";

		//Saving hrelang versions into array
		var pageVersions = {};
		$( 'link[rel="alternate"]' ).each(function() {

			var pageVersionCode = $(this).attr( "hreflang" );
			var pageVersionUrl = $(this).attr( "href" );

			pageVersions[ pageVersionCode ] = pageVersionUrl;
		});

		//Go through all versions (Const versions) of the site and compare with hreflang
		//Use standard domain or, if available other versions page url (hreflang) to steer users
		for (var versionCode in versions) {

			if(typeof pageVersions[ versionCode ] !== "undefined") {
				//hreflang with page url for this version isn't available - using the url of index page
				console.log("key " + versionCode + " has value " + pageVersions[ versionCode ]);

				var versionUrl = pageVersions[ versionCode ];
			}
			else {
				//hreflang with page url for this version is available. Use it :-)
				var versionUrl = "https://" + versions[ versionCode ];
			}

			versionName = capitalizeFirstLetter( versions[ versionCode ]);

			codeVersions += '<a href="' + versionUrl + '" class="version-selection--version"><div class="version-selection--flag" style="background-image: url(/images/versions/' + versionCode + '.png);"></div><span class="version-selection--link">' + versionName +  '</span></a>';
		}
		var codeToInsert = '<div class="modal"><div class="modal-content"><div class="modal-body"><span class="h2-style">Deutsch lernen in deiner Sprache</span><p>Wähle deine Sprache aus:</p><div class="version-selection">' + codeVersions + '</div><div class="modal-close" id="trigger-modal-close"></div></div></div></div>';
		openLegacyModal( codeToInsert );
	});

	/////////////////////////////////
	//REGISTRATION / LOGIN start
	/////////////////////////////////

	//open login modal
	$(document).on('click', '.open-account, .open-premium-account', function() {

		var targetUrl = $(this).attr("data-target") || "";
		$('#modal-login').attr("data-target", targetUrl);

		// Pre-fill email from localStorage and move focus to password field
		var savedEmail = localStorage.getItem("loginEmail");
		if (savedEmail !== null) {
			$(".form-login .input-username").val(savedEmail);
		}

		openModal('login');
	});

	// Exposed globally so openModal('signup') can call it regardless of trigger path
	window.initSignupPanel = function() {
		var siteLanguage = $(".footer").attr("data-lang");
		if (siteLanguage == "DE" || siteLanguage == "NL") {
			$('#signup-terms-row').show();
			$('#signup-terms-text').html(texto.JS_REGISTRATION_TERMS);
			$(".form-register .input-datenschutz").prop("checked", false);
			$('#signup-terms-bottom').html('').css("display", "none");
		} else {
			$('#signup-terms-row').hide();
			$(".form-register .input-datenschutz").prop("checked", true);
			$('#signup-terms-bottom').html(texto.JS_REGISTRATION_TERMS);
		}
		loadjs("https://www.google.com/recaptcha/api.js");
	};

	//open registration modal
	$(document).on('click', '.create-account, .create-premium-account', function() {

		var $signupPanel = $('#modal-signup');

		if ($(this).hasClass("create-premium-account")) {
			$signupPanel.attr("data-premium-order", "1");
			$signupPanel.attr("data-trainer", "");
		} else {
			$signupPanel.attr("data-premium-order", "");
			$signupPanel.attr("data-trainer", $(this).attr("data-trainer") == "1" ? "1" : "");
		}


		openModal('signup');
	});

	//open password forgotten modal
	$(document).on('click', '.password-forgotten', function() {

		var savedEmail = localStorage.getItem("loginEmail");
		if (savedEmail !== null) {
			$(".form-password-forgotten .input-username").val(savedEmail);
		}

		openModal('forgotpassword');
	});

	//open ask-for-email modal (legacy path for preliminary accounts)
	function askForEmail() {

		var codeToInsert = '<div class="modal modal-ask-for-email"><div class="modal-content modal-content-ask-for-email"><div class="modal-body"><span class="h2-style">' + texto.JS_ASK_FOR_EMAIL_HEADLINE + '</span><p>' + texto.JS_ASK_FOR_EMAIL_TEXT + '</p><form class="form form-ask-for-email" method="post"><label>' + texto.JS_ASK_FOR_EMAIL_EMAIL + '</label><input placeholder="' + texto.JS_ASK_FOR_EMAIL_EMAIL_PLACEHOLDER + '" class="input-text input-email" type="text" name="email"><label class="label-terms"><input type="checkbox" name="subscribe_newsletter" class="input-newsletter" value="1">' + texto.JS_REGISTRATION_NEWSLETTER + '</label><input type="submit" value="' + texto.JS_ASK_FOR_EMAIL_BUTTON + '"><div class="form-status"></div></form><div class="modal-close" id="trigger-modal-close">&times;</div></div></div></div>';
		openLegacyModal( codeToInsert );
	}


	//perform login
	$(document).on('submit','.form-login',function(e) {
		e.preventDefault();

		var targetUrl = "";
		if ($('#modal-login').attr("data-target") != "") {
			targetUrl = $('#modal-login').attr("data-target");
		}

		var xhttp = new XMLHttpRequest();
		xhttp.onreadystatechange = function() {
			if (this.readyState == 4 && this.status == 200) {

				//Action after success
				$(".form-login .form-status").html('');

				if (this.responseText.indexOf("1p:") === 0) {
					window.location.href = urlPrefix + this.responseText.substring(3);
				}
				else if (this.responseText == 1) {
					if (targetUrl != "" && targetUrl != "undefined") {
						window.location.href = targetUrl;
					}
					else {
						window.location.href = urlPrefix + '/account/';
					}


				}
				else if (this.responseText == 12) {
					$(".versionselector").html( texto.JS_PRELIMINARY_ACCOUNT_LINKS );
					closeModal();
					askForEmail();
				}
				else if (this.responseText == 2) {
					$(".form-login").prepend('<div class="form-error-message">' + texto.JS_LOGIN_ERROR1 + '</div>');
				}
				else if (this.responseText == 4) {
					$(".form-login").prepend('<div class="form-error-message">' + texto.JS_LOGIN_ERROR2 + '</div>');
				}
				else if (this.responseText == 5) {
					$(".form-login").prepend('<div class="form-error-message">' + texto.JS_LOGIN_ERROR3 + '</div>');
				}
				else if (this.responseText == 42) {
					$(".form-login").prepend('<div class="form-error-message">' + texto.JS_LOGIN_ERROR4 + '</div>');
				}
				else {
					$(".form-login").prepend('<div class="form-error-message">' + texto.JS_LOGIN_ERROR5 + '</div>');
				}
			}
		};

		var formUsername = $(".form-login .input-username").val();
		var formPassword = $(".form-login .input-password").val();

		$(".form-login .form-error-message").remove();
		$(".form-login .form-status").html('<img src="' + urlPrefix + '/images/wait.gif">');

		xhttp.open("POST", urlPrefix + "/ajax/login.php" , true);

		xhttp.timeout = 10000;
		xhttp.ontimeout = function (e) {
			// Was passiert bei Timeout?
		};

		localStorage.setItem("loginEmail", formUsername);

		xhttp.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
		xhttp.send("ajax=1&username=" + formUsername + "&password=" + encodeURIComponent(formPassword)  + "&version=" + $(".footer").attr("data-lang"));

	});

	//perform registration
	$(document).on('submit','.form-register',function(e) {
		e.preventDefault();

		var xhttp = new XMLHttpRequest();
		xhttp.onreadystatechange = function() {
			if (this.readyState == 4 && this.status == 200) {

				//Action after success
				$(".form-register .form-status").html('');

				if (this.responseText.indexOf("1p:") === 0) {
					window.location.href = urlPrefix + this.responseText.substring(3);
				}
				else if (this.responseText == 1 || this.responseText == 11) {

					if ($('#modal-signup').attr("data-premium-order") == "1") {
						console.log("TIME TO PAY");
						$(".premium-box .premium-button").removeClass("create-premium-account");
						$(".premium-box .premium-button").removeClass("open-premium-account");
						$(".premium-box .premium-button").removeClass("premium-trigger2");
						$(".premium-box .premium-button").addClass("order-choose-subscription");

						$(".order-step1").hide();
						$(".order-step2").show();

						//Toogle Payment Options for Currency
						var chosenCurrency = $(".premium-button").attr("data-currency");
						updatePaymentOptions(chosenCurrency);

						//Overgive subscription
						var chosenSubscription = $(".premium-button").attr("data-subscription");

						$("#paymentbutton, .premium-box").attr("data-subscription", chosenSubscription);

						trackCheckouts ("step1_user", "");

						var modalLowerContent = '';
						//var modalLowerContent = '<span class="h2-style">Lingua Premium</span><p>' + $(".main-text").html() + '</p>' + $(".checkout-section").html();
					}
					else {
						$(".open-account").remove();
						var modalLowerContent = '<span class="h2-style">' + texto.JS_REGISTRATION_SUCCESS_HEADLINE2 + '</span><p style="text-align:left">' + texto.JS_REGISTRATION_SUCCESS_TEXT2 + '</p>';

						if ($('#modal-signup').attr("data-trainer") == "1") {
							console.log("Reg through trainer");
							loadExercise( $(".app-exercise").attr("data-discipline") );
							$(".trainer-overlay-cta").remove();
							$(".linguaapp .app-panel").css({"max-height": "none", "overflow" : "auto"});
						}
					}

					$('#modal-signup .modal__top').hide();
				$('#modal-signup .modal__shade').html('<span class="h2-style">' + texto.JS_REGISTRATION_SUCCESS_HEADLINE + '</span><p style="text-align:left">' + texto.JS_REGISTRATION_SUCCESS_TEXT + '</p>' + modalLowerContent + '');
					//$("body").prepend('<div><div class="container"><div class="content">' + texto.JS_WARNING_NOT_ACTIVE + '</div></div></div>');
					$(".versionselector").html( texto.JS_PRELIMINARY_ACCOUNT_LINKS );

					$('html,body').scrollTop(0);

					// Broadcast authenticated state. The vocabulary trainer
					// (and anything else gated on guest-only) listens and
					// undoes its guest-limit lock without a page reload.
					document.dispatchEvent(new CustomEvent('lingua:auth-success', {
						detail: { method: 'registration' }
					}));

					/*
					var targetUrl = "";
					if ($(this).closest(".modal-login").attr("data-target") != "") {
						targetUrl = $(this).closest(".modal-login").attr("data-target");
					}
					*/
				}
				else {
					var errorMessage = this.responseText.split(';');
					$(".form-register").prepend('<div class="form-error-message">' + texto.JS_REGISTRATION_ERROR + ' ' + errorMessage[1] + '</div>');
				}
			}
		};

		var formVorname = $(".form-register .input-vorname").val();
		var formEmail = $(".form-register .input-email").val();
		var formUsername = $(".form-register .input-username").val();
		var formPassword = $(".form-register .input-password").val();
		var formrecaptcha = $(".g-recaptcha-response").val();

		var formDatenschutz = 0;
		if ($(".form-register  .input-datenschutz").is(':checked')) {
			formDatenschutz = 1;
		}
		var formNewsletter = 0;
		if ($(".form-register .input-newsletter").is(':checked')) {
			formNewsletter = 1;
		}

		$(".form-register .form-error-message").remove();
		$(".form-register .form-status").html('<img src="' + urlPrefix + '/images/wait.gif">');

		if (localStorage.getItem("LebenslaufDaten") !== null)  {
			var storedData = localStorage.getItem('LebenslaufDaten');
			console.log("Daten zur Übernahme im localStorage");
		}
		else {
			var storedData = "";
		}

		xhttp.open("POST", urlPrefix + "/ajax/register.php" , true);

		xhttp.timeout = 20000;
		xhttp.ontimeout = function (e) {
			//Was passiert bei Timeout?
		};

		localStorage.setItem("loginEmail", formEmail);

		xhttp.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
		xhttp.send("ajax=1&email=" + formEmail + "&username=" + formUsername + "&password=" + encodeURIComponent(formPassword) + "&vorname=" + formVorname + "&datenschutz_agreed=" + formDatenschutz + "&subscribe_newsletter=" + formNewsletter +  "&g-recaptcha-response=" + formrecaptcha + "&stored=" + storedData + "&version=" + $(".footer").attr("data-lang"));

	});

	//perform password reset
	$(document).on('submit','.form-password-forgotten',function(e) {
		e.preventDefault();

		var xhttp = new XMLHttpRequest();
		xhttp.onreadystatechange = function() {
			if (this.readyState == 4 && this.status == 200) {

				//action after success
				$(".form-password-forgotten .form-status").html('');

				if (this.responseText == 1) {
					$('#modal-forgotpassword .modal__shade').html('<div style="padding:2rem"><span class="h2-style">' + texto.JS_PASSWORD_FORGOTTEN_SUCCESS_HEADLINE + '</span><p>' + texto.JS_PASSWORD_FORGOTTEN_SUCCESS_TEXT + '</p></div>');
				}
				else {
					var errorMessage = this.responseText.split(';');
					$(".form-password-forgotten").prepend('<div class="form-error-message">' + texto.JS_FORM_ERROR + ' ' + errorMessage[1] + '</div>');
				}
			}
		};

		var formUsername = $(".form-password-forgotten .input-username").val();

		$(".form-password-forgotten .form-error-message").remove();
		$(".form-password-forgotten .form-status").html('<img src="' + urlPrefix + '/images/wait.gif">');

		xhttp.open("POST", urlPrefix + "/ajax/password-forgotten.php" , true);

		xhttp.timeout = 5000;
		xhttp.ontimeout = function (e) {
			//Was passiert bei Timeout?
		};

		xhttp.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
		xhttp.send("ajax=1&username=" + formUsername + "&version=" + $(".footer").attr("data-lang"));

	});

	//perform ask for password
	$(document).on('submit','.form-ask-for-email',function(e) {
		e.preventDefault();

		var xhttp = new XMLHttpRequest();
		xhttp.onreadystatechange = function() {
			if (this.readyState == 4 && this.status == 200) {

				//action after success
				$(".form-ask-for-email .form-status").html('');

				if (this.responseText == 1) {
					$(".modal-content-ask-for-email").html('<div class="modal-body"><span class="h2-style">' + texto.JS_ASK_FOR_EMAIL_SUCCESS_HEADLINE + '</span><p>' + texto.JS_ASK_FOR_EMAIL_SUCCESS_TEXT + '</p></div><div class="modal-close" id="trigger-modal-close">&times;</div>');

				}
				else {
					if (this.responseText == 2) {
						$(".form-ask-for-email").prepend('<div class="form-error-message">' + texto.JS_ASK_FOR_EMAIL_ERROR_NO + '</div>');
					}
					if (this.responseText == 3) {
						$(".form-ask-for-email").prepend('<div class="form-error-message">' + texto.JS_ASK_FOR_EMAIL_ERROR_INVALID + '</div>');
					}
					if (this.responseText == 4) {
						$(".form-ask-for-email").prepend('<div class="form-error-message">' + texto.JS_ASK_FOR_EMAIL_ERROR_TAKEN + '</div>');
					}
					if (this.responseText == 5) {
						$(".form-ask-for-email").prepend('<div class="form-error-message">' + texto.JS_ASK_FOR_EMAIL_ERROR_OTHER + '</div>');
					}
				}
			}
		};

		var formEmail = $(".form-ask-for-email .input-email").val();
		var formNewsletter = 0;
		if ($(".form-ask-for-email .input-newsletter").is(':checked')) {
			formNewsletter = 1;
		}

		$(".form-ask-for-email .form-error-message").remove();
		$(".form-ask-for-email .form-status").html('<img src="' + urlPrefix + '/images/wait.gif">');

		xhttp.open("POST", urlPrefix + "/ajax/ask-for-email.php" , true);

		xhttp.timeout = 5000;
		xhttp.ontimeout = function (e) {
			//Was passiert bei Timeout?
		};

		xhttp.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
		xhttp.send("ajax=1&email=" + formEmail + "&subscribe_newsletter=" + formNewsletter +  "&version=" + $(".footer").attr("data-lang"));

	});


	//General modal functions

	//Close the modal by click on X
	$(document).on('click','.modal-close, .modal-deny, .modal-confirm, .close-modal', function() {
		$(this).closest(".modal").remove();
		$("body").css({"overflow": ""});;
	});

	//Close modal by clicking outside the actual dialogue
	$(document).on('click','.modal', function(e) {
		if ($(this).hasClass("fixed-modal") || $(this).hasClass("modal-cropper") || $(this).hasClass("modal-login") || $(this).hasClass("modal-signature") || $(this).hasClass("modal-register") || $(this).hasClass("modal-invoice")) {
			//this modal is not allowed to be closed
		}
		else {
			if (e.target !== this)
			return;

			$(this).closest(".modal").remove();
		}
	});

	/////////////////////////////////
	//REGISTRATION / LOGIN end
	/////////////////////////////////

	/////////////////////////////////
	//GENERAL FUNCTIONS start
	/////////////////////////////////

	//Check e-mail syntax
	function isEmail(email) {
	  var regex = /^([a-zA-Z0-9_.+-])+\@(([a-zA-Z0-9-])+\.)+([a-zA-Z0-9]{2,4})+$/;
	  return regex.test(email);
	}

	//load other js resource
	function loadjs(filename) {
		if ($('script[src="' +filename + '" ]').length > 0){
			$('script[src="' +filename + '" ]').remove();
		}

		var fileref=document.createElement('script');
		fileref.setAttribute("type","text/javascript");
		fileref.setAttribute("src", filename);

		if (typeof fileref!="undefined") {
			document.getElementsByTagName("head")[0].appendChild(fileref);
		}
	}

	/////////////////////////////////
	//GENERAL FUNCTIONS end
	/////////////////////////////////

	/////////////////////////////////
	//PREMIUM ORDER PROCESS start
	/////////////////////////////////

	//Guest Checkout Click
	$(document).on('click','.premium-trigger', function(e) {
		var refInfo = $(this).attr("data-ref");
		trackCheckouts ("guest", refInfo);
	});
	$(document).on('click','.premium-trigger2', function(e) {
		var refInfo = $(this).attr("data-ref");
		trackCheckouts ("step1_guest", refInfo);
	});


	function trackCheckouts (type, ref) {

		var scriptUrl = urlPrefix + "/ajax/t.php";

		var xhttp = new XMLHttpRequest();
		xhttp.onreadystatechange = function() {
			if (this.readyState == 4 && this.status == 200) {
				console.log("Checkout: " + type);
			}
		};

		xhttp.open("POST", scriptUrl , true);

		xhttp.timeout = 5000;
		xhttp.ontimeout = function (e) {
			//Was passiert bei Timeout?
		};

		xhttp.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
		xhttp.send( "type=" + type + "&ref=" + ref);
	}


	function updatePaymentOptions (currency) {

		if (currency == "EUR") {
			$("#pay_with_sofort").show();

			$("#pay_with_eps").show();
			$("#pay_with_bancontact").show();
			$("#pay_with_ideal").show();
			$("#pay_with_giropay").show();
		}
		else {
			$("#pay_with_sofort").hide();

			$("#pay_with_eps").hide();
			$("#pay_with_bancontact").hide();
			$("#pay_with_ideal").hide();
			$("#pay_with_giropay").hide();
		}

		$("#pay_with_paypal").hide();	//Generally hide the paypal radion button as there is a button

		if (currency == "AED" || currency == "TRY" || currency == "INR" || currency == "CNY" || currency == "UAH" || currency == "MAD" || currency == "EGP") {
			$(".payment-button-paypal").hide();
		}
		else {
			$(".payment-button-paypal").show();
		}

			//Stripe Case
			$("#pay_with_cc_and_wallets").hide();
			$("#pay_with_creditcard").show();
			$("#pay_with_payu").hide();
			$("#pay_with_blik").hide();

			$(".card-payment-section").show();
			$("#paymentoptions, .premium-button, .premium-button-price").hide();


		$('#paymentoptions').find('.payment-option:visible:first input').prop("checked", true);
	}


	$(document).on('click','.order-choose-subscription', function() {

		$(".order-step1").hide();
		$(".premium-list").hide();
		$(".order-step2").show();
		$(".order-summary").show();

		var chosenCurrency = $(this).attr("data-currency");

		//Update Paypal SDK (requires currency code)

		if ( chosenCurrency != "CNY" && chosenCurrency != "EGP" && chosenCurrency != "TRY" && chosenCurrency != "MAD" && chosenCurrency != "UAH" ) {

			var paypalSdkUrl = $( "#paypalSdkJs" ).attr( "src" );

			if (typeof paypalSdkUrl != "undefined") {

				var urlParts = paypalSdkUrl.split( "&currency=" );

				if ( urlParts[ 1 ] != chosenCurrency) {
					paypalSdkUrl = urlParts[ 0 ] + "&currency=" + chosenCurrency;

					$( "#paypalSdkJs" ).attr( "src", paypalSdkUrl );
				}
			}
		}
		else {
			$("#paypal-button-container").html("");
		}

		//Toogle Payment Options for Currency
		updatePaymentOptions(chosenCurrency);

		//Set subscription information
		var chosenSubscription = $(this).attr("data-subscription");
		$("#paymentbutton, .premium-box").attr("data-subscription", chosenSubscription);

		$("#subscription_type").val( chosenSubscription );


		//Set price information
		var chosenSubscriptionPrice = $(this).attr("data-price");
		$("#paymentbutton, .premium-box").attr("data-price", chosenSubscriptionPrice);

		var chosenSubscriptionFormattedPrice = $(this).attr("data-formatted-price");
		$(".premium-button-price .currency-string").html( chosenSubscriptionFormattedPrice );
		$("#payment-form button .currency-string").html( chosenSubscriptionFormattedPrice );

		//Caption
		var subscriptionCaption = $(this).closest(".subscription-box").find(".premium-button-price").html();
		$(".order-step2 .premium-button-price").html( subscriptionCaption );

		$(".order-summary__product-caption").html( $(this).attr("data-subscription-name") );
		$(".order-summary__formatted-price").html( chosenSubscriptionFormattedPrice );

		//Subtitle (Summary of conditions)
		$(".premium-conditions .currency-string").html( chosenSubscriptionFormattedPrice );
		$(".premium-conditions .period-string").html( $(this).attr("data-subscription-name") );


		//Initiate Stripe (Wallets and Stripe integration)
		initiateCreditCardPayment();

   	$('html, body').animate({
        scrollTop: $(".premium-box").offset().top
    }, 300);

		trackCheckouts ("step1_user", chosenCurrency);
	});

	function startWaitForPremium() {
		waitForPremium();
		setInterval(waitForPremium, 5000);
	}
	function waitForPremium() {
		console.log("checked now");

		var scriptUrl = urlPrefix + "/" + "premium/";

		var xhttp = new XMLHttpRequest();
		xhttp.onreadystatechange = function() {
			if (this.readyState == 4 && this.status == 200) {
				if (this.responseText == "1") {
					console.log("Premium");
					window.location.replace(scriptUrl + "?success=1");

				}
				else {
					console.log("Not Premium");
				}
			}
		};

		xhttp.open("POST", scriptUrl , true);
		xhttp.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
		xhttp.send( "action=check_premium" );
	}

	if ($(".premium-button").hasClass( "order-choose-subscription" )) {
		//Preparation of Stripe SdK to speed up loading of payment buttons

		if (!$('#ccSdkJs').length) {

			var ccSdkJs = document.createElement("script");
			var ccJs = document.createElement("script");

			ccSdkJs.setAttribute('type', 'text/javascript');
			ccSdkJs.setAttribute('id', 'ccSdkJs');
			ccSdkJs.setAttribute('async', '');
			ccSdkJs.src = "https://js.stripe.com/v3/";
			document.head.appendChild(ccSdkJs);

			ccSdkJs.onload = function () {
				ccJs.setAttribute('type', 'text/javascript');
				ccJs.setAttribute('id', 'ccJs');
				ccJs.setAttribute('async', '');
				ccJs.src = urlPrefix + "/js/payment.js?v=0.14";
				document.head.appendChild(ccJs);

				ccJs.onload = function () {
					//Don't start the checkout
				};
			};
		}
	}

	function initiateCreditCardPayment() {

		//1) Load Stripe SdK when it isn't loaded
		//2) When accomplished, load the script

		if (!$('#ccSdkJs').length) {

			var ccSdkJs = document.createElement("script");
			var ccJs = document.createElement("script");

			ccSdkJs.setAttribute('type', 'text/javascript');
			ccSdkJs.setAttribute('id', 'ccSdkJs');
			ccSdkJs.setAttribute('async', '');
			ccSdkJs.src = "https://js.stripe.com/v3/";
			document.head.appendChild(ccSdkJs);

			ccSdkJs.onload = function () {
				ccJs.setAttribute('type', 'text/javascript');
				ccJs.setAttribute('id', 'ccJs');
				ccJs.setAttribute('async', '');
				ccJs.src = urlPrefix + "/js/payment.js?v=0.14";
				document.head.appendChild(ccJs);

				ccJs.onload = function () {
					//Don't start the checkout
				};
			};
		}
		else {
			startCheckout();
		}
	}




	$(document).on('click','.display-premium-content', function(e) {
		var sectionId = $(this).attr("data-section-id");
		$('[data-section-id="' + sectionId + '"] tr.hidden-premium-content').css("display", "table-row");
		$('[data-section-id="' + sectionId + '"] li.hidden-premium-content').css("display", "list-item");
		$(this).remove();

		//On big screens, nicely distribute the entries (even column size)
		if ($( document ).width() > 800) {


			var leftColumn = $('.content_text_left[data-section-id="' + sectionId + '"]')
			var rightColumn = $('.content_text_right[data-section-id="' + sectionId + '"]')

			var leftColumnCount = $(leftColumn).find("tr").length;
			var rightColumnCount = $(rightColumn).find("tr").length;

			//When there are more entries on right side
			if (rightColumnCount > leftColumnCount) {

				var rightOverlap = rightColumnCount - leftColumnCount;
				var elementsToMove = Math.ceil(rightOverlap / 2);

				var chosenElements = $(rightColumn).find(".premium-content").slice(0,elementsToMove);

				$( chosenElements ).each(function() {
					$(this).appendTo( $(leftColumn).find("table") );
				});
			}
		}


	});




	//Change Currency
	$(document).on('click','.change-currency', function(e) {
		$(this).hide();
		$(".change-currency-content").show();
		$(".checkout-transfer").hide();
	});

	$(document).on('click','.select-currency', function(e) {

		var currencyCode = $(this).attr("data-currency-code");

		var currencyFormattedPrice1Month = $(this).attr("data-formatted-price-1month");
		var currencyPrice1Month = $(this).attr("data-price-1month");
		var currencyFormattedPrice3Months = $(this).attr("data-formatted-price-3months");
		var currencyPrice3Months = $(this).attr("data-price-3months");
		var currencyFormattedPrice1Year = $(this).attr("data-formatted-price-1year");
		var currencyPrice1Year = $(this).attr("data-price-1year");


		$(".card-payment-section, .premium-conditions").css("display", "");
		$("#paymentoptions, .premium-button, .premium-button-price").show();

		localStorage.setItem("previouslyChosenCurrency", currencyCode);

		//updatePaymentOptions(currencyCode);

		$(".order-step1").show();
		$(".premium-list").show();
		$(".order-step2").hide();
		$(".order-summary").hide();

		$("#paymentbutton").attr("data-currency", currencyCode);
		$('.premium-button').attr("data-currency", currencyCode);

		$('.premium-button[data-subscription="1month"]').attr("data-price", currencyPrice1Month);
		$('.premium-button[data-subscription="1month"]').attr("data-formatted-price", currencyFormattedPrice1Month);
		$('.premium-button[data-subscription="3months"]').attr("data-price", currencyPrice3Months);
		$('.premium-button[data-subscription="3months"]').attr("data-formatted-price", currencyFormattedPrice3Months);
		$('.premium-button[data-subscription="1year"]').attr("data-price", currencyPrice1Year);
		$('.premium-button[data-subscription="1year"]').attr("data-formatted-price", currencyFormattedPrice1Year);

		$(".premium-box").attr("data-currency", currencyCode);

		$('.subscription-box[data-subscription="1month"] .currency-string').html( currencyFormattedPrice1Month );
		$('.subscription-box[data-subscription="3months"] .currency-string').html( currencyFormattedPrice3Months );
		$('.subscription-box[data-subscription="1year"] .currency-string').html( currencyFormattedPrice1Year );

		$('.premium-conditions .currency-string').text( currencyFormattedPrice1Month );
		$(".premium-conditions .period-string").html( $('.order-choose-subscription[data-subscription="1month"]').attr("data-subscription-name") );

		$(".form-currency").val( currencyCode );
		$(".select-currency").css("font-weight", "normal");

		$(this).css("font-weight", "bold");

		if (currencyCode == "EUR" || currencyCode == "TRY") {
			$(".checkout-transfer").show();
		}
		$(".checkout-transfer").attr("data-currency", currencyCode);

		$(".change-currency-content").hide();
		$(".change-currency").show();
	});

/////////////////////////////////
//PREMIUM ORDER PROCESS end
/////////////////////////////////



/////////////////////////////////
//TEXT SECTION start
/////////////////////////////////

//Get previous setting
if ($('div.texts--list').length) {

	if ($('div.texts--list').attr("data-js") == "1") {
		if (localStorage.getItem( "texts_settings_view" )) {
			chosenView = localStorage.getItem( "texts_settings_view" );
		}
		else {
			chosenView = "free";
		}
		texts_update_content( chosenView );
	}
}

//Set content choice
$(document).on('click','.texts--settings--select',function(e) {

	var chosenView = $(this).attr("data-view");
	localStorage.setItem( "texts_settings_view", chosenView);
	texts_update_content( chosenView );
});

function texts_update_content( view ) {

	if ( view == "free" || view == "premium" ) {
		$( '.texts--list' ).show();
		$( '.texts--calendar' ).hide();

		if ( view == "free" ) {
			$( '.texts--list tr[data-is-premium="0"]' ).show();
			$( '.texts--list tr[data-is-premium="1"]' ).hide();
		}
		if ( view == "premium" ) {
			$( '.texts--list tr[data-is-premium="0"]' ).hide();
			$( '.texts--list tr[data-is-premium="1"]' ).show();
		}
	}
	else if ( view == "calendar" ) {
		$( '.texts--list' ).hide();
		$( '.texts--calendar' ).show();
	}

	//Buttons
	$( '.texts--settings .button' ).removeClass("button--texts__chosen");
	$( '.texts--settings .button[data-view="' + view + '"]' ).addClass("button--texts__chosen");
}

/////////////////////////////////
//TEXT SECTION end
/////////////////////////////////

$(document).on('click','.show-more-information',function(e) {
	$( ".more-information" ).css("display", "block");
	$( this ).css("display", "none");
});

/* Functions to trigger registrations and premium sales */


$(document).on('click','.open-premium',function(e) {
	var codeToInsert = '<div class="modal modal-ask-for-email"><div class="modal-content modal-content-ask-for-email"><div class="modal-body" style="padding-top:1rem"><span class="h2-style">' + texto.JS_MODAL_PREMIUM_HEADLINE + '</span><p>' + texto.JS_MODAL_PREMIUM_TEXT + '</p><a href="/premium/" class="button">' + texto.JS_MODAL_PREMIUM_BUTTON + '</a><div class="modal-close" id="trigger-modal-close">&times;</div></div></div></div>';
	openLegacyModal( codeToInsert );
});



var _getAccountModalHtml = null;

$(document).on('click','[data-action="show-modal"]',function(e) {
	var type = $(this).attr('data-type');
	if (type === 'login-required' || type === 'login-required-audio') {
		var endpoint = type === 'login-required-audio' ? '/_modals/get_account_audio.php' : '/_modals/get_account.php';

		// Variant support — caller may pass data-section / data-variant to
		// differentiate the prompt (e.g. vocabulary guest-limit). Cache is
		// disabled when variants are in play so each context renders fresh.
		var lrSection = $(this).attr('data-section') || '';
		var lrVariant = $(this).attr('data-variant') || '';
		if (lrSection || lrVariant) {
			var qs = [];
			if (lrSection) qs.push('section=' + encodeURIComponent(lrSection));
			if (lrVariant) qs.push('variant=' + encodeURIComponent(lrVariant));
			endpoint += '?' + qs.join('&');
		}
		var useCache = (type === 'login-required' && !lrVariant && _getAccountModalHtml);
		if (useCache) {
			document.getElementById('modal-login-required').innerHTML = _getAccountModalHtml;
			openModal('login-required');
		} else {
			fetch(endpoint)
				.then(function(r) { return r.text(); })
				.then(function(html) {
					if (type === 'login-required' && !lrVariant) _getAccountModalHtml = html;
					document.getElementById('modal-login-required').innerHTML = html;
					openModal('login-required');
				})
				.catch(function(err) { console.error('Get account modal error:', err); });
		}
	} else if (type === 'upsell') {
		var section = $(this).attr('data-section') || 'exercises';
		var variant = $(this).attr('data-variant') || '';
		var url = '/_modals/upsell.php?section=' + encodeURIComponent(section);
		if (variant) url += '&variant=' + encodeURIComponent(variant);
		// Time-sensitive variants (daily-limit shows "resets in X hours and
		// Y minutes") get a cache buster so the numbers refresh on each open.
		if (variant === 'daily-limit') url += '&_=' + Date.now();
		fetch(url)
			.then(function(r) { return r.text(); })
			.then(function(html) {
				document.getElementById('modal-upsell-body').innerHTML = html;
				openModal('upsell');
			})
			.catch(function(err) { console.error('Upsell modal error:', err); });
	}
});



});
