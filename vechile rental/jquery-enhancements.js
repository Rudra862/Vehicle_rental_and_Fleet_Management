'use strict';

/* =====================================================================
   DriveEase – jquery-enhancements.js
   Demonstrates jQuery & AJAX (Traditional vs AJAX Model):
   - jQuery Selectors, Syntax & DOM Manipulation
   - jQuery Events & Delegated Event Handling
   - jQuery Effects (fadeIn, fadeOut, slideToggle, slideUp, slideDown)
   - jQuery Traversing (.closest, .find, .siblings, .next, .parent)
   - jQuery AJAX ($.ajax / $.getJSON) against JSON Server / db.json
   ===================================================================== */

(function ($) {
    if (!$) {
        console.warn('[jquery-enhancements.js] jQuery not loaded.');
        return;
    }

    $(function () {
        const DE = window.DriveEase || {};
        const API = window.DriveEaseAPI || {};
        const jsonServerBase = API.JSON_SERVER_BASE || 'http://localhost:3001';

        /* ── Helper: jQuery AJAX with JSON Server -> ./db.json fallback ── */
        function jqueryFetchCollection(resource, onSuccess) {
            $.ajax({
                url: `${jsonServerBase}/${resource}`,
                method: 'GET',
                dataType: 'json',
                timeout: 1000
            })
            .done(function (data) {
                if (Array.isArray(data)) onSuccess(data);
            })
            .fail(function () {
                $.getJSON('./db.json')
                    .done(function (db) {
                        if (db && Array.isArray(db[resource])) {
                            onSuccess(db[resource]);
                        }
                    })
                    .fail(function (jqErr, textStatus) {
                        console.warn('[jQuery Ajax] Could not load ' + resource + ':', textStatus);
                    });
            });
        }

        /* ══════════════════════════════════════════════════════════════
           1. VEHICLES PAGE ENHANCEMENTS (vehicles.html)
           ══════════════════════════════════════════════════════════════ */
        if ($('#vehicleFilterBar').length) {
            // A. Load Live Fleet Promotion asynchronously using jQuery $.ajax()
            jqueryFetchCollection('promotions', function (promos) {
                const activePromo = promos.find(p => p && p.active);
                if (!activePromo || $('.live-promo-banner').length) return;

                const $banner = $(`
                    <div class="live-promo-banner" style="display:none;">
                        <div class="promo-left">
                            <span class="promo-badge">${activePromo.badge || 'LIVE'}</span>
                            <span class="promo-text">${activePromo.text}</span>
                        </div>
                        <button type="button" class="promo-close-btn" aria-label="Dismiss announcement">&times;</button>
                    </div>
                `);

                $('main .section:first-child .container').prepend($banner);
                $banner.fadeIn(320);
            });

            // Delegated click handler with jQuery traversing + fadeOut effect
            $(document).on('click', '.promo-close-btn', function () {
                $(this).closest('.live-promo-banner').fadeOut(220, function () {
                    $(this).remove();
                });
            });

            // B. Enhance filter buttons with smooth jQuery effect on count label
            $(document).on('click', '#vehicleFilterBar .filter', function () {
                $('#filterCount').stop(true, true).fadeOut(70).fadeIn(140);
            });

            // C. Add interactive OOP Safety Spec toggle badge on each vehicle card
            $('.vehicle-card').each(function () {
                const $card = $(this);
                const vid = $card.data('vehicleId') || $card.attr('data-vehicle-id');
                if (!vid || !DE.VehicleStore) return;

                const vehicleObj = DE.VehicleStore.getById(vid);
                if (!vehicleObj || typeof vehicleObj.getSafetyNote !== 'function') return;

                const $content = $card.find('.vehicle-content');
                if ($content.length && !$content.find('.safety-tip-box').length) {
                    const $toggle = $('<button type="button" class="safety-tip-toggle">Safety &amp; Features ▾</button>');
                    const $box = $(`<div class="safety-tip-box" style="display:none;">✓ ${vehicleObj.getSafetyNote()}</div>`);
                    $content.find('.vehicle-bottom').before($toggle).before($box);
                }
            });

            // Delegated Event Handling + jQuery Traversing (.next, .closest, .siblings) + Effects (.slideToggle, .slideUp)
            $(document).on('click', '.safety-tip-toggle', function (e) {
                e.preventDefault();
                const $btn = $(this);
                const $card = $btn.closest('.vehicle-card');

                // Collapse tips on sibling cards in the same grid
                $card.siblings('.vehicle-card').find('.safety-tip-box').slideUp(180);
                $card.siblings('.vehicle-card').find('.safety-tip-toggle').removeClass('open').html('Safety &amp; Features ▾');

                $btn.toggleClass('open');
                $btn.html($btn.hasClass('open') ? 'Safety &amp; Features ▴' : 'Safety &amp; Features ▾');
                $btn.next('.safety-tip-box').stop(true, true).slideToggle(200);
            });

            // Highlight price on card hover using jQuery traversing
            $(document).on('mouseenter', '.vehicle-card', function () {
                $(this).find('.vehicle-price').addClass('price-highlight');
            }).on('mouseleave', '.vehicle-card', function () {
                $(this).find('.vehicle-price').removeClass('price-highlight');
            });
        }

        /* ══════════════════════════════════════════════════════════════
           2. CONTACT PAGE FAQ ACCORDION + AJAX SUBMIT (contact.html)
           ══════════════════════════════════════════════════════════════ */
        if ($('#contactForm').length) {
            // Render FAQ section asynchronously via jQuery AJAX without page reload
            const $faqSection = $(`
                <section class="section soft" id="faqSection">
                    <div class="container">
                        <p class="eyebrow">QUICK ANSWERS</p>
                        <h2>Frequently Asked Questions</h2>
                        <p class="lead" style="margin-bottom:24px;">Instant answers loaded asynchronously via jQuery AJAX.</p>
                        <div class="faq-list" id="faqList">
                            <p class="muted">Loading FAQs...</p>
                        </div>
                    </div>
                </section>
            `);

            $('main').append($faqSection);

            jqueryFetchCollection('faqs', function (faqs) {
                const $list = $('#faqList');
                $list.empty();

                if (!faqs.length) {
                    $list.html('<p class="muted">No FAQs available at the moment.</p>');
                    return;
                }

                $.each(faqs, function (index, item) {
                    const $faqItem = $(`
                        <div class="faq-item">
                            <button type="button" class="faq-question" aria-expanded="false">
                                <span>${item.question}</span>
                                <span class="faq-chevron">+</span>
                            </button>
                            <div class="faq-answer" style="display:none;">
                                <p>${item.answer}</p>
                            </div>
                        </div>
                    `);
                    $list.append($faqItem);
                });
            });

            // jQuery Accordion Event Handling, Traversing (.closest, .siblings, .find, .next) & Effects (.slideToggle, .slideUp)
            $(document).on('click', '.faq-question', function () {
                const $btn = $(this);
                const $item = $btn.closest('.faq-item');
                const isOpening = !$btn.hasClass('open');

                $item.siblings('.faq-item').find('.faq-answer').slideUp(200);
                $item.siblings('.faq-item').find('.faq-question')
                    .removeClass('open')
                    .attr('aria-expanded', 'false')
                    .find('.faq-chevron').text('+');

                $btn.toggleClass('open', isOpening).attr('aria-expanded', String(isOpening));
                $btn.find('.faq-chevron').text(isOpening ? '−' : '+');
                $btn.next('.faq-answer').stop(true, true).slideToggle(220);
            });
        }
    });
})(window.jQuery);
