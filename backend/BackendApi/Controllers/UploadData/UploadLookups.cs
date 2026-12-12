using BackendApi.Models.TableConstants;

namespace BackendApi.Controllers.UploadData;

/// <summary>
/// The lookup codes an uploaded row may use, per row field, taken from the
/// lists <see cref="Repositories.TableConstants.TableConstantsRepository"/>
/// loads (QV_VS_LOOKUP_RO), plus the fixed 0–9 list of Granulo and Hardness.
/// Codes are matched case-insensitively, as SQL Server's default collation
/// compares them, and spaces around a code are ignored (Constraints.md §4).
/// </summary>
public sealed class UploadLookups
{
    /// <summary>Row fields that must hold one of their list's codes (or be empty).</summary>
    public static readonly IReadOnlyList<string> Fields =
    [
        "lithoCode", "colorCode", "redoxCode", "ca", "om", "omFacies", "py", "ox", "sedim",
        "granulo", "hardness"
    ];

    // Granulo and Hardness are one digit (Constraints.md §1); they have no
    // database list, so they are always checked.
    private static readonly string[] Digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
    private static readonly HashSet<string> DigitFields = ["granulo", "hardness"];

    // Code (any case) → the list's own spelling.
    private readonly Dictionary<string, Dictionary<string, string>> _codes;

    /// <param name="codes">
    /// Allowed codes per field in <see cref="Fields"/>. A field with no codes
    /// (missing or an empty list) is not checked: the list is unavailable,
    /// which Constraints.md §10 makes a warning, not an error.
    /// </param>
    public UploadLookups(IReadOnlyDictionary<string, IEnumerable<string?>> codes)
    {
        _codes = Fields.ToDictionary(
            field => field,
            field =>
            {
                var list = DigitFields.Contains(field)
                    ? Digits
                    : codes.TryGetValue(field, out var given) ? given : [];
                var byCode = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

                foreach (var code in list)
                {
                    var trimmed = code?.Trim();
                    if (!string.IsNullOrEmpty(trimmed))
                    {
                        byCode.TryAdd(trimmed, trimmed);
                    }
                }

                return byCode;
            });
    }

    public static UploadLookups From(TableConstantsResponse lists) => new(
        new Dictionary<string, IEnumerable<string?>>
        {
            ["lithoCode"] = lists.LithoCode.Select(item => item.LithoCode),
            ["colorCode"] = lists.ColourCode.Select(item => item.ColourCode),
            ["redoxCode"] = lists.RedoxCode.Select(item => item.RedoxCode),
            ["ca"] = lists.CaCode.Select(item => item.CaCode),
            ["om"] = lists.OmCode.Select(item => item.OmCode),
            ["omFacies"] = lists.OmFaciesCode.Select(item => item.OmFaciesCode),
            ["py"] = lists.PyCode.Select(item => item.PyCode),
            ["ox"] = lists.OxCode.Select(item => item.OxCode),
            ["sedim"] = lists.SedimCode.Select(item => item.SedimCode)
        });

    /// <summary>False when the field's list is unavailable, so its codes cannot be checked.</summary>
    public bool IsChecked(string field) =>
        _codes.TryGetValue(field, out var codes) && codes.Count > 0;

    /// <summary>The code is in the field's list, ignoring case and surrounding spaces.</summary>
    public bool IsKnown(string field, string code) =>
        _codes.TryGetValue(field, out var codes) && codes.ContainsKey(code.Trim());

    /// <summary>
    /// The code as the list spells it ("01m" → "01M"), or the trimmed code
    /// when the list does not have it.
    /// </summary>
    public string ListSpelling(string field, string code)
    {
        var trimmed = code.Trim();
        return _codes.TryGetValue(field, out var codes) && codes.TryGetValue(trimmed, out var listCode)
            ? listCode
            : trimmed;
    }
}
