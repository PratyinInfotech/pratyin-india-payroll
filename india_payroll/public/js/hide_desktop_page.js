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

	// 2. Page-render guard, for the boot fallback above -- that path reaches
	// the page without ever putting "desktop" in the URL, so re_route alone
	// would miss it.
	if (frappe.views && frappe.views.pageview) {
		const original_show = frappe.views.pageview.show;
		frappe.views.pageview.show = function (name) {
			const target = name || (frappe.boot && frappe.boot.home_page);
			if (target === DESKTOP_PAGE) {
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
