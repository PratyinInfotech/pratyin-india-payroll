// Copyright (c) 2026, Frappe Technologies Pvt. Ltd. and contributors
// For license information, please see license.txt

// Removes the Desktop app-picker grid (/desk/desktop) from this deployment.
//
// The merged "Home" sidebar is the only navigation surface this HRMS uses, so
// the stock launcher grid is dead weight: it lists modules that are hidden
// everywhere else, and landing on it costs an extra click through "Home"
// before anyone reaches a usable page. Rather than leave it reachable and
// trust that nobody finds it, every route that can reach it is redirected to
// the Home workspace.
//
// Frappe can put a user on that page three different ways, so all three are
// closed here:
//
//   1. An explicit route -- /desk/desktop, /app/desktop (which 301s to the
//      former), a bookmark, the back button, or frappe.set_route("desktop").
//   2. The boot fallback -- frappe.views.pageview.show() falls back to
//      frappe.boot.home_page when handed no page name, and core sets that to
//      "desktop" whenever the configured home page cannot be loaded (see
//      add_home_page in frappe/boot.py). boot.py's force_home_page() repairs
//      the boot value server-side; this is the client half of the same net.
//   3. The sidebar header dropdown -- the "Desktop" entry under the logo.
//
// The render guard in 2 also covers a bare /desk, a separate bug with the same
// cure. An empty route makes router.render() call pageview.show(""), which
// resolves to frappe.boot.home_page -- on this site, this app's own
// "home-redirect" page. That page redirects from on_page_load, and on_page_load
// runs only inside the frappe.views.Page constructor. The second time anyone
// lands on a bare /desk the cached page is reused, the constructor is skipped,
// the redirect never fires, and the user is left on a blank page wearing
// whichever sidebar Frappe happens to fall back to. So an empty page name and
// "home-redirect" are sent Home here too, instead of being rendered at all.
//
// Page role permissions are deliberately NOT used for this. Page.is_permitted()
// admits anyone holding a listed role, and frappe.get_roles() hands
// Administrator every role, so a role gate could never hide the page from
// Administrator -- and the brief here is every user, no exceptions.
(function () {
	const DESKTOP_PAGE = "desktop";

	// The same target the `home-redirect` page uses for `desktop:home_page`,
	// so every way into this deployment lands in one place.
	const HOME_ROUTE = "home";

	function go_home() {
		// replace_route: the blocked page must not leave a history entry, or
		// the back button would throw the user straight back into it.
		frappe.route_flags.replace_route = true;
		frappe.set_route(HOME_ROUTE);
	}

	// 1. Route-level redirect. frappe.router.route() consults frappe.re_route
	// before it parses or renders anything, so the swap happens without the
	// grid ever painting.
	frappe.re_route = frappe.re_route || {};
	frappe.re_route[DESKTOP_PAGE] = HOME_ROUTE;

	// 2. Page-render guard. Catches the boot fallback AND a bare /desk:
	// an empty route renders the "home-redirect" page, whose redirect lives
	// in on_page_load and so only fires the first time. On every later visit
	// the cached page is shown blank with the Stock sidebar, so intercept it here.
	const REDIRECT_PAGES = [DESKTOP_PAGE, "home-redirect"];
	if (frappe.views && frappe.views.pageview) {
		const original_show = frappe.views.pageview.show;
		frappe.views.pageview.show = function (name) {
			const target = name || (frappe.boot && frappe.boot.home_page);
			if (!name || REDIRECT_PAGES.includes(target)) {
				go_home();
				return;
			}
			return original_show.apply(this, arguments);
		};
	}

	// 3. Drop the "Desktop" item from the sidebar header dropdown. Both
	// methods below read this.dropdown_items, which the constructor has
	// already built, so the entry is filtered out of the instance's own array
	// by whichever one runs first.
	if (frappe.ui && frappe.ui.SidebarHeader) {
		const drop_desktop_item = function (header) {
			if (!Array.isArray(header.dropdown_items)) return;
			header.dropdown_items = header.dropdown_items.filter(
				(item) => !item || item.name !== DESKTOP_PAGE
			);
		};

		["setup_app_switcher", "populate_dropdown_menu"].forEach((method) => {
			const original = frappe.ui.SidebarHeader.prototype[method];
			if (!original) return;
			frappe.ui.SidebarHeader.prototype[method] = function () {
				drop_desktop_item(this);
				return original.apply(this, arguments);
			};
		});
	}
})();
