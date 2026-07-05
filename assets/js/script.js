// Remember Me Moving — site interactions

document.addEventListener('DOMContentLoaded', function () {

    // Mobile nav toggle
    var hamburger = document.querySelector('.hamburger');
    var nav = document.querySelector('header nav');
    if (hamburger && nav) {
        hamburger.addEventListener('click', function () {
            hamburger.classList.toggle('open');
            nav.classList.toggle('mobile-open');
        });
        nav.querySelectorAll('a').forEach(function (link) {
            link.addEventListener('click', function () {
                hamburger.classList.remove('open');
                nav.classList.remove('mobile-open');
            });
        });
    }

    // FAQ accordion
    document.querySelectorAll('.faq-item').forEach(function (item) {
        var q = item.querySelector('.faq-q');
        q.addEventListener('click', function () {
            var wasOpen = item.classList.contains('open');
            document.querySelectorAll('.faq-item.open').forEach(function (open) {
                open.classList.remove('open');
            });
            if (!wasOpen) item.classList.add('open');
        });
    });

    // Contact form success swap (Web3Forms posts in a new tab via target="_blank",
    // so we optimistically show the success state on submit)
    var contactForm = document.getElementById('contactForm');
    var formSuccess = document.getElementById('form-success');
    if (contactForm && formSuccess) {
        contactForm.addEventListener('submit', function () {
            setTimeout(function () {
                contactForm.style.display = 'none';
                formSuccess.style.display = 'block';
            }, 400);
        });
    }

    var heroForm = document.getElementById('heroForm');
    if (heroForm) {
        heroForm.addEventListener('submit', function () {
            var btn = heroForm.querySelector('.hf-submit');
            if (btn) {
                setTimeout(function () {
                    btn.innerHTML = '<i class="fas fa-check"></i> Request Sent';
                }, 400);
            }
        });
    }

    // Scroll reveal
    var revealEls = document.querySelectorAll('.fade-in');
    if ('IntersectionObserver' in window && revealEls.length) {
        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12 });
        revealEls.forEach(function (el) { observer.observe(el); });
    } else {
        revealEls.forEach(function (el) { el.classList.add('visible'); });
    }
});