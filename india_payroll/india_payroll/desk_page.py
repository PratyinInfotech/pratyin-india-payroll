import frappe
from frappe.desk.desk_page import get as get_page_doc

DESKTOP_PAGE = "desktop"


# guest-whitelisted-method fires on any allow_guest endpoint. This one is a
# drop-in override of frappe.desk.desk_page.getpage, which core itself ships
# as allow_guest=True; the flag has to match or unauthenticated callers would
# start getting a different error from the one frappe's own frontend expects.
# Nothing here widens access: the function refuses one page name and otherwise
# delegates to core's implementation untouched, so it is strictly more
# restrictive than the method it replaces.
@frappe.whitelist(allow_guest=True)  # nosemgrep
def getpage(name: str):
	"""
	override_whitelisted_methods replacement for frappe.desk.desk_page.getpage.

	This is the server-side half of hiding the Desktop app-picker grid. The
	client-side guards in public/js/hide_desktop_page.js redirect every route
	that leads to the page, but they are only JavaScript: they do nothing if
	the asset fails to load, and they do not stop anyone calling
	/api/method/frappe.desk.desk_page.getpage?name=desktop directly, which
	stock Frappe answers for any logged-in user.

	Page-level role permissions cannot close that hole. Page.is_permitted()
	admits anyone holding a listed role, and frappe.get_roles() hands
	Administrator every role, so no combination of roles on the Page record
	can hide it from Administrator. Refusing the page here is the only place
	the rule holds for every user without forking frappe.

	Every other page is passed straight through to core's implementation.
	"""
	if name == DESKTOP_PAGE:
		frappe.response["403"] = 1
		raise frappe.PermissionError(frappe._("The Desktop page is disabled on this site."))

	doc = get_page_doc(name)
	frappe.response.docs.append(doc)
