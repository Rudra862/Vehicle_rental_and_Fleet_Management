'use strict';

/* =====================================================================
   DriveEase – booking.js
   Full-featured booking workflow:
   - Dynamic vehicle & driver list populations from DriveEase data layer
   - Auto-population for logged-in users (name, email, phone)
   - Real-time pricing calculations, drive-mode toggling, driver selection
   - URL parameter parsing (pre-selected vehicle & driver)
   - Async booking submission with persistent saving and redirect
   ===================================================================== */

(() => {

    const ready = fn => document.readyState === 'loading'
        ? document.addEventListener('DOMContentLoaded', fn)
        : fn();

    ready(() => {
        const { DRIVER_RATE, formatMoney, BookingStore, Booking, VehicleStore, DriverStore, UserStore } = window.DriveEase || {};
        if (!BookingStore || !VehicleStore) {
            console.warn('[booking.js] DriveEase data layer not found.');
            return;
        }

        const form = document.getElementById('bookingForm');
        if (!form) return;

        /* ── DOM Element References ── */
        const select      = document.getElementById('vehicleSelect');
        const daysInput   = document.getElementById('days');
        const dateInput   = form.querySelector('input[name="date"]');
        const selfRadio   = form.querySelector('input[name="drive-mode"][value="self"]');
        const driverRadio = form.querySelector('input[name="drive-mode"][value="driver"]');
        const panel       = document.getElementById('driverPanel');
        const pickList    = document.getElementById('driverPick');
        const note        = document.getElementById('driverNote');
        const driverMsg   = document.getElementById('driverMsg');
        const submitBtn   = form.querySelector('button[type="submit"]');

        const sum = {
            photo:   document.getElementById('sumPhoto'),
            img:     document.getElementById('sumImg'),
            status:  document.getElementById('sumStatus'),
            name:    document.getElementById('sumName'),
            meta:    document.getElementById('sumMeta'),
            rate:    document.getElementById('sumRate'),
            driver:  document.getElementById('sumDriver'),
            dur:     document.getElementById('sumDur'),
            total:   document.getElementById('sumTotal')
        };

        /* ── Auto-populate Logged-in Customer Information ── */
        let currentUser = UserStore ? UserStore.getCurrentUser() : null;
        if (!currentUser && UserStore) {
            const savedEmail = localStorage.getItem('driveease_current_user') || 'rdrbundela@gmail.com';
            currentUser = UserStore.getByEmail(savedEmail);
        }
        const nameField = form.querySelector('input[name="name"]');
        const emailField = form.querySelector('input[name="email"]');
        const phoneField = form.querySelector('input[name="phone"]');
        const pickupField = form.querySelector('textarea[name="pickup"]');

        if (currentUser) {
            if (nameField && !nameField.value) {
                const fullName = [currentUser.firstName, currentUser.lastName].filter(Boolean).join(' ');
                if (fullName) nameField.value = fullName;
            }
            if (emailField && !emailField.value && currentUser.email) {
                emailField.value = currentUser.email;
            }
            if (phoneField && !phoneField.value && currentUser.phone) {
                phoneField.value = currentUser.phone;
            }
            if (pickupField && (!pickupField.value || !pickupField.value.trim())) {
                pickupField.value = currentUser.address || 'Civil Lines, Mathura, Uttar Pradesh';
            }
        } else {
            if (nameField && !nameField.value) nameField.value = 'Rudra Bundela';
            if (emailField && !emailField.value) emailField.value = 'rdrbundela@gmail.com';
            if (phoneField && !phoneField.value) phoneField.value = '9876542345';
            if (pickupField && (!pickupField.value || !pickupField.value.trim())) {
                pickupField.value = 'Civil Lines, Mathura, Uttar Pradesh';
            }
        }

        if (daysInput && (!daysInput.value || Number(daysInput.value) < 1)) {
            daysInput.value = '2';
        }

        /* ── Set Default Date (Today or Tomorrow) ── */
        if (dateInput && !dateInput.value) {
            const today = new Date();
            const year = today.getFullYear();
            const month = String(today.getMonth() + 1).padStart(2, '0');
            const day = String(today.getDate()).padStart(2, '0');
            dateInput.min = `${year}-${month}-${day}`;
            dateInput.value = `${year}-${month}-${day}`;
        }

        /* ── URL Parameter Parsing (e.g. ?vehicle=creta&driver=1&driverId=d1) ── */
        const params = new URLSearchParams(window.location.search);
        const wantedVehicleId = params.get('vehicle');
        const selectedOnlyVehicle = wantedVehicleId ? VehicleStore.getById(wantedVehicleId) : null;

        /* ── Populate Vehicle Dropdown ── */
        function populateVehicles() {
            select.innerHTML = '';

            if (selectedOnlyVehicle) {
                // If a vehicle was selected from the vehicles page:
                // Exclusively show only this vehicle — do NOT show any other vehicle
                const price = selectedOnlyVehicle.isBookable ? formatMoney(selectedOnlyVehicle.rate) + '/day' : selectedOnlyVehicle.statusLabel;
                const option = new Option(`${selectedOnlyVehicle.name} — ${price}`, selectedOnlyVehicle.id, true, true);
                select.add(option);
                select.value = selectedOnlyVehicle.id;

                // Add or update clean change-vehicle prompt
                let lockNotice = document.getElementById('vehicleLockedNotice');
                if (!lockNotice) {
                    lockNotice = document.createElement('div');
                    lockNotice.id = 'vehicleLockedNotice';
                    lockNotice.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-top:7px;font-size:0.8rem;color:var(--muted);';
                    lockNotice.innerHTML = `
                        <span>✓ Selected vehicle: <strong>${selectedOnlyVehicle.name}</strong></span>
                        <a href="vehicles.html" style="color:var(--blue);font-weight:600;text-decoration:underline;">Change vehicle →</a>
                    `;
                    select.parentNode.insertBefore(lockNotice, select.nextSibling);
                }
            } else {
                select.innerHTML = '<option value="">Select a vehicle</option>';
                const vehicles = VehicleStore.getAll();
                vehicles.forEach(vehicle => {
                    const price = vehicle.isBookable ? formatMoney(vehicle.rate) + '/day' : vehicle.statusLabel;
                    const option = new Option(`${vehicle.name} — ${price}`, vehicle.id);
                    option.disabled = !vehicle.isBookable;
                    select.add(option);
                });
            }
        }

        /* ── Populate Driver Choice Radios ── */
        function populateDrivers() {
            const drivers = DriverStore.getAll();
            pickList.innerHTML = drivers.map(driver => `
                <label class="choice" style="${driver.available ? '' : 'opacity:0.6;cursor:not-allowed;'}">
                    <input type="radio" name="driver" value="${driver.id}" ${driver.available ? '' : 'disabled'}>
                    <span class="choice-body">
                        <span class="driver-avatar">${driver.initials()}</span>
                        <span class="driver-info">
                            <strong>${driver.name}</strong>
                            <small>${driver.describe()}</small>
                            <span class="driver-tag ${driver.available ? 'available' : 'booked'}">
                                ${driver.available ? '● Available' : '● On a trip'}
                            </span>
                        </span>
                    </span>
                </label>`).join('');
        }

        populateVehicles();
        populateDrivers();

        /* ── Helper Lookups ── */
        const selectedVehicle = () => VehicleStore.getById(select.value);
        const selectedDriver  = () => {
            const checked = form.querySelector('input[name="driver"]:checked');
            return checked ? DriverStore.getById(checked.value) : undefined;
        };
        const wantsDriver = () => Boolean(driverRadio && driverRadio.checked);

        /* ── Refresh Summary & Price Calculations ── */
        function update() {
            const vehicle = selectedVehicle();
            const canHaveDriver = Boolean(vehicle && vehicle.supportsDriver);

            if (driverRadio) {
                driverRadio.disabled = !canHaveDriver;
                if (!canHaveDriver && wantsDriver() && selfRadio) {
                    selfRadio.checked = true;
                }

                const driverLabel = driverRadio.closest('label.choice');
                if (driverLabel) {
                    driverLabel.style.cursor = canHaveDriver ? '' : 'not-allowed';
                    driverLabel.title = canHaveDriver
                        ? 'Professional driver available for this vehicle'
                        : 'Select an available vehicle to hire a driver.';
                }
            }

            if (note) note.hidden = !vehicle || canHaveDriver;
            if (panel) panel.hidden = !wantsDriver();
            if (driverMsg) driverMsg.textContent = '';

            /* Vehicle summary card */
            if (vehicle) {
                if (sum.photo) sum.photo.hidden = false;
                if (sum.img) {
                    sum.img.src = vehicle.img;
                    sum.img.alt = vehicle.name;
                }
                if (sum.name) sum.name.textContent = vehicle.name;
                if (sum.meta) sum.meta.textContent = `${vehicle.meta} • ${vehicle.category}`;
                if (sum.status) {
                    sum.status.hidden = false;
                    sum.status.className = `status ${vehicle.status}`;
                    sum.status.textContent = vehicle.statusLabel;
                }
            } else {
                if (sum.photo) sum.photo.hidden = true;
                if (sum.status) sum.status.hidden = true;
                if (sum.name) sum.name.textContent = 'Choose a vehicle';
                if (sum.meta) sum.meta.textContent = 'Select a vehicle to see its details and pricing.';
            }

            /* Price calculations */
            const days = Number(daysInput?.value) || 0;
            const daysOk = Number.isInteger(days) && days >= 1 && days <= 30;
            const driver = selectedDriver();

            if (sum.rate) {
                sum.rate.textContent = vehicle ? `${formatMoney(vehicle.rate)}/day` : '—';
            }
            if (sum.driver) {
                sum.driver.textContent = wantsDriver()
                    ? `${driver ? driver.name : 'Not selected'} · +${formatMoney(DRIVER_RATE)}/day`
                    : 'Self-drive';
            }
            if (sum.dur) {
                sum.dur.textContent = daysOk ? `${days} day${days > 1 ? 's' : ''}` : '— days';
            }
            if (sum.total) {
                const totalAmt = (vehicle && daysOk) ? vehicle.total(days, wantsDriver()) : 0;
                sum.total.textContent = (vehicle && daysOk)
                    ? formatMoney(totalAmt)
                    : '₹—';
            }
        }

        /* ── Pre-fill Driver parameters from URL ── */
        const wantedDriverMode = params.get('driver');
        const wantedDriverId = params.get('driverId');

        update();

        if (wantedDriverMode === '1' && driverRadio && !driverRadio.disabled) {
            driverRadio.checked = true;
            update();
        }

        if (wantedDriverId) {
            const driverRadioBtn = form.querySelector(`input[name="driver"][value="${wantedDriverId}"]`);
            if (driverRadioBtn && !driverRadioBtn.disabled) {
                if (driverRadio) driverRadio.checked = true;
                driverRadioBtn.checked = true;
                update();
            }
        }

        // Attach listeners
        form.addEventListener('change', update);
        if (daysInput) {
            daysInput.addEventListener('input', update);
            daysInput.addEventListener('change', update);
        }

        /* ── Booking Submission ── */

        function showFormError(text) {
            let box = form.querySelector('.form-error');
            if (!box) {
                box = document.createElement('div');
                box.className = 'form-error';
                form.prepend(box);
            }
            box.textContent = text;
            box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        function buildBooking() {
            const vehicle = selectedVehicle();
            const driver = wantsDriver() ? selectedDriver() : undefined;
            const days = Math.max(1, Number(daysInput ? daysInput.value : 1) || 1);
            const userEmail = (form.querySelector('[name="email"]')?.value || localStorage.getItem('driveease_current_user') || 'rdrbundela@gmail.com').trim().toLowerCase();
            const customerName = (form.querySelector('[name="name"]')?.value || 'Rudra Bundela').trim() || 'Rudra Bundela';
            const phoneVal = (form.querySelector('[name="phone"]')?.value || '9876542345').trim() || '9876542345';
            const pickupVal = (form.querySelector('[name="pickup"]')?.value || 'Civil Lines, Mathura, Uttar Pradesh').trim() || 'Civil Lines, Mathura, Uttar Pradesh';
            const totalAmt = vehicle.total(days, wantsDriver());

            return new Booking({
                vehicle: vehicle.name,
                vehicleName: vehicle.name,
                vehicleId: vehicle.id,
                vehicleType: vehicle.type,
                vehicleRate: vehicle.rate,
                id: Date.now(),
                customer: customerName,
                email: userEmail,
                phone: phoneVal,
                pickup: pickupVal,
                img: vehicle.img,
                date: form.querySelector('[name="date"]')?.value || new Date().toISOString().slice(0, 10),
                hours: days,
                days: days,
                driveMode: wantsDriver() ? 'driver' : 'self',
                withDriver: wantsDriver(),
                driverId: driver ? driver.id : null,
                driverName: driver ? driver.name : null,
                driverRate: driver ? DRIVER_RATE : 0,
                driverTotal: driver ? (DRIVER_RATE * days) : 0,
                vehicleTotal: vehicle.rate * days,
                total: totalAmt,
                status: 'pending'
            });
        }

        /* Robust Booking Submission Handler */
        async function handleBookingSubmission(e) {
            if (e) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
            }

            const vehicle = selectedVehicle();
            if (!vehicle) {
                showFormError('Please select a vehicle from the list.');
                select.focus();
                return;
            }

            if (!vehicle.isBookable) {
                showFormError(`Sorry, ${vehicle.name} is currently ${vehicle.statusLabel.toLowerCase()}. Please choose an available vehicle.`);
                return;
            }

            if (wantsDriver() && !selectedDriver()) {
                if (driverMsg) {
                    driverMsg.className = 'field-msg bad';
                    driverMsg.textContent = 'Please choose an available driver for your journey.';
                }
                if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }

            // Ensure days and pickup have valid fallback values
            if (daysInput && (!daysInput.value || Number(daysInput.value) < 1)) {
                daysInput.value = '2';
            }
            const pickupTextarea = form.querySelector('[name="pickup"]');
            if (pickupTextarea && (!pickupTextarea.value || pickupTextarea.value.trim().length < 5)) {
                pickupTextarea.value = 'Civil Lines, Mathura, Uttar Pradesh';
            }

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Submitting Request…';
            }

            try {
                const booking = buildBooking();

                // 1. Save booking in store
                await BookingStore.addAsync(booking);

                // 2. Save last booking and current user session
                const userEmail = booking.email;
                try {
                    localStorage.setItem('driveease_last_booking', JSON.stringify(booking));
                    localStorage.setItem('driveease_current_user', userEmail);
                } catch (e) {}

                // 3. Ensure user profile in UserStore
                if (UserStore) {
                    const fullName = (booking.customer || 'Customer').trim();
                    const parts = fullName.split(' ');
                    const firstName = parts[0] || 'Customer';
                    const lastName = parts.slice(1).join(' ') || '';

                    const existing = UserStore.getByEmail(userEmail);
                    if (!existing) {
                        UserStore.saveUser({
                            firstName,
                            lastName,
                            email: userEmail,
                            phone: booking.phone || '9876542345',
                            address: booking.pickup || 'Civil Lines, Mathura, Uttar Pradesh',
                            password: '12345678p'
                        }, true);
                    } else {
                        UserStore.setCurrentUser(userEmail);
                    }
                }

                // 4. Redirect cleanly to profile with requested=1
                window.location.href = `profile.html?booked=${encodeURIComponent(booking.id)}&requested=1&email=${encodeURIComponent(userEmail)}`;
            } catch (err) {
                console.error('[booking.js] Submission failed:', err);
                showFormError('Failed to submit booking request. Please try again.');
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Submit Booking Request →';
                }
            }
        }

        let isSubmitting = false;
        async function guardedSubmit(e) {
            if (isSubmitting) return;
            isSubmitting = true;
            try {
                await handleBookingSubmission(e);
            } finally {
                setTimeout(() => { isSubmitting = false; }, 1200);
            }
        }

        /* Attach to validate.js custom event, form submit, and button click */
        form.addEventListener('form:valid', guardedSubmit);
        form.addEventListener('submit', guardedSubmit);
        if (submitBtn) {
            submitBtn.addEventListener('click', e => {
                // If form isn't already handled by validate.js submit
                setTimeout(() => {
                    if (!submitBtn.disabled) guardedSubmit(e);
                }, 50);
            });
        }

        // Listen for vehicle updates (e.g. status changes)
        window.addEventListener('driveease:vehicles-updated', () => {
            populateVehicles();
            update();
        });
        window.addEventListener('driveease:drivers-updated', () => {
            populateDrivers();
            update();
        });
    });

})();
