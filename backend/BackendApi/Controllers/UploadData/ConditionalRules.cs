using System.Text.Json;

namespace BackendApi.Controllers.UploadData;

/// <summary>
/// The conditional rules of Constraints.md §5, the same as
/// <c>findConditionalRuleIssues</c> in the frontend's rawLithoValidation.ts
/// (codes and messages must stay identical; the shared cases in
/// shared/validation-fixtures check both). Codes are compared exactly, after
/// being written as their list spells them, so "01m" counts as "01M".
/// </summary>
public static class ConditionalRules
{
    // Rule 1: OM Facies is required when OM has a value or Litho is one of these.
    private static readonly HashSet<string> OmFaciesLithoCodes = ["01M", "24M", "46M", "0-L", "26L", "L--"];

    // Rule 2: CA is required when Litho is one of these.
    private static readonly HashSet<string> CaLithoCodes = ["0-C", "26C", "CA-"];

    // Rule 3: OX is required when Redox is one of these.
    private static readonly HashSet<string> OxRequiredRedoxCodes = ["O", "Y", "lY", "lGrB", "GnRd", "BrGn"];

    // Rule 4: OX must be empty when Redox is one of these.
    private static readonly HashSet<string> OxEmptyRedoxCodes = ["Bl", "dGn", "Gr", "WGr", "GrGn", "GnGr"];

    /// <summary>The message of every rule <paramref name="row"/> breaks.</summary>
    public static IEnumerable<string> FindIssues(JsonElement row, UploadLookups lookups)
    {
        string Code(string field) =>
            row.TryGetProperty(field, out var value) && value.ValueKind == JsonValueKind.String
                ? lookups.ListSpelling(field, value.GetString()!)
                : "";

        var lithoCode = Code("lithoCode");
        var redoxCode = Code("redoxCode");
        var hasOm = Code("om") != "";
        var hasOmFacies = Code("omFacies") != "";
        var hasCa = Code("ca") != "";
        var hasOx = Code("ox") != "";

        if ((hasOm || OmFaciesLithoCodes.Contains(lithoCode)) && !hasOmFacies)
        {
            yield return "OM Facies is required for the selected OM or Litho value.";
        }

        if (hasOmFacies && !hasOm)
        {
            yield return "OM is required when OM Facies has a value.";
        }

        if (CaLithoCodes.Contains(lithoCode) && !hasCa)
        {
            yield return "CA is required for this Litho code.";
        }

        if (OxRequiredRedoxCodes.Contains(redoxCode) && !hasOx)
        {
            yield return "OX is required for this Redox code.";
        }

        if (OxEmptyRedoxCodes.Contains(redoxCode) && hasOx)
        {
            yield return "OX must be empty for this Redox code.";
        }
    }
}
