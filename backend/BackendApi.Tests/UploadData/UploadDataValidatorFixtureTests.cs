using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using BackendApi.Controllers.UploadData;

namespace BackendApi.Tests.UploadData;

/// <summary>
/// Runs the shared upload validation cases (shared/validation-fixtures) against
/// <see cref="UploadDataValidator"/>. The frontend runs the same file against
/// the Upload Data page (tests/validationFixtures.test.ts), so the page and the
/// server cannot drift apart.
/// </summary>
public sealed partial class UploadDataValidatorFixtureTests
{
    private static readonly JsonObject Fixtures = JsonNode.Parse(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", "upload-cases.json")))!
        .AsObject();

    public static TheoryData<string> CaseNames()
    {
        var names = new TheoryData<string>();
        foreach (var fixtureCase in Fixtures["cases"]!.AsArray())
        {
            names.Add(fixtureCase!["name"]!.GetValue<string>());
        }
        return names;
    }

    [Theory]
    [MemberData(nameof(CaseNames))]
    public void Case(string name)
    {
        var fixtureCase = Fixtures["cases"]!.AsArray()
            .Single(item => item!["name"]!.GetValue<string>() == name)!;

        var result = UploadDataValidator.Validate(BuildDocument(fixtureCase), BuildLookups(fixtureCase));

        var errorRows = result.Errors
            .Select(error => RowPrefix().Match(error))
            .Where(match => match.Success)
            .Select(match => int.Parse(match.Groups[1].Value))
            .Distinct()
            .Order()
            .ToArray();
        var expectedRows = fixtureCase["errorRows"]!.AsArray()
            .Select(row => row!.GetValue<int>())
            .ToArray();

        Assert.Equal(expectedRows, errorRows);
        Assert.Equal(fixtureCase["blocks"]!.GetValue<bool>(), result.Errors.Count > 0);
    }

    private static string BuildDocument(JsonNode fixtureCase)
    {
        var document = Fixtures["baseDocument"]!.DeepClone().AsObject();
        if (fixtureCase["document"] is JsonObject overrides)
        {
            foreach (var (key, value) in overrides)
            {
                document[key] = value?.DeepClone();
            }
        }

        var rows = new JsonArray();
        foreach (var row in fixtureCase["rows"]!.AsArray())
        {
            if (row is JsonObject values)
            {
                var merged = Fixtures["baseRow"]!.DeepClone().AsObject();
                foreach (var (key, value) in values)
                {
                    merged[key] = value?.DeepClone();
                }
                rows.Add(merged);
            }
            else
            {
                rows.Add(row?.DeepClone());
            }
        }

        document["rows"] = rows;
        return document.ToJsonString();
    }

    // No "lookups" key: the default lists. "lookups": null: lists unavailable.
    private static UploadLookups BuildLookups(JsonNode fixtureCase)
    {
        var lists = fixtureCase.AsObject().TryGetPropertyValue("lookups", out var given)
            ? given
            : Fixtures["defaultLookups"];

        var codes = new Dictionary<string, IEnumerable<string?>>();
        if (lists is JsonObject byField)
        {
            foreach (var (field, list) in byField)
            {
                codes[field] = list!.AsArray().Select(code => (string?)code!.GetValue<string>()).ToList();
            }
        }

        return new UploadLookups(codes);
    }

    [GeneratedRegex(@"^Row (\d+):")]
    private static partial Regex RowPrefix();
}
