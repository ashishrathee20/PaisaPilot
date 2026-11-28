// Returns { start, end } for a named range ending now.
// All starts are at local midnight so transactions earlier on the first day are included.
const getDateRange = (range, now = new Date()) => {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let start;

    switch (range) {
        case "daily":
            start = today;
            break;
        case "weekly":
            // Week starts on Sunday, matching the frontend filter.
            start = new Date(today);
            start.setDate(today.getDate() - today.getDay());
            break;
        case "yearly":
            start = new Date(now.getFullYear(), 0, 1);
            break;
        case "monthly":
        default:
            start = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    return { start, end: new Date(now) };
};

export default getDateRange;
