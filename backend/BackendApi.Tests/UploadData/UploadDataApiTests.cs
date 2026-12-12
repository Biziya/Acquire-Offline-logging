using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json.Nodes;
using BackendApi.Models.TableConstants;
using BackendApi.Models.UploadData;
using BackendApi.Repositories.TableConstants;
using BackendApi.Repositories.UploadData;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace BackendApi.Tests.UploadData;

public sealed class UploadDataApiTests : IClassFixture<ApiFactory>
{
    private const string Route = "/api/upload-data";

    private readonly ApiFactory _factory;

    public UploadDataApiTests(ApiFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task SendsTheFilteredJsonOnceAndReportsTheRowCount()
    {
        var repository = new FakeUploadDataRepository();
        var json = TestDocuments.Valid().ToJsonString();

        var response = await CreateClient(repository).PostAsync(Route, FileContent(json));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<UploadDataResponse>();
        Assert.True(body!.Success);
        Assert.Equal("Data uploaded successfully.", body.Message);
        Assert.Equal("GTZO_0001_1", body.Drillhole);
        Assert.Equal("ZOOVCH", body.Project);
        Assert.Equal(1, body.TotalRows);

        var call = Assert.Single(repository.Calls);
        Assert.Equal(TestDocuments.ValidStoredProcedureJson, call.Json);
        Assert.Equal("GTZO_0001_1", call.Drillhole);
        Assert.Equal("upload.json", call.FileName);
        Assert.Equal(@"BDOM\jsmith", call.UserName);
    }

    [Fact]
    public async Task ProcessesEveryRowInOneProcedureCall()
    {
        // The size of the reference export yashgaa.json (53 rows).
        var repository = new FakeUploadDataRepository();
        var json = TestDocuments.WithRows(53).ToJsonString();

        var response = await CreateClient(repository)
            .PostAsync(Route, FileContent(json, "yashgaa.json"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<UploadDataResponse>();
        Assert.Equal(53, body!.TotalRows);
        var call = Assert.Single(repository.Calls);
        Assert.Equal(53, JsonNode.Parse(call.Json)!["rows"]!.AsArray().Count);
        Assert.Equal("yashgaa.json", call.FileName);
    }

    [Fact]
    public async Task RejectsInvalidJsonWithoutCallingTheDatabase()
    {
        var repository = new FakeUploadDataRepository();

        var response = await CreateClient(repository).PostAsync(Route, FileContent("{ \"rows\": [ }"));

        await AssertFailure(response, HttpStatusCode.BadRequest, "Invalid JSON file.");
        Assert.Empty(repository.Calls);
    }

    [Fact]
    public async Task RejectsInvalidUtf8AsInvalidJson()
    {
        var content = new MultipartFormDataContent();
        content.Add(new ByteArrayContent([0x7B, 0xFF, 0x7D]), "file", "upload.json");

        var response = await CreateClient(new FakeUploadDataRepository()).PostAsync(Route, content);

        await AssertFailure(response, HttpStatusCode.BadRequest, "Invalid JSON file.");
    }

    [Fact]
    public async Task ReturnsRowErrorsForInvalidLithologyData()
    {
        var repository = new FakeUploadDataRepository();
        var document = TestDocuments.Valid();
        document.Remove("drillhole");
        document["rows"]![0]!["lithoTo"] = "1";

        var response = await CreateClient(repository).PostAsync(Route, FileContent(document.ToJsonString()));

        var body = await AssertFailure(response, HttpStatusCode.BadRequest, "Invalid lithology data.");
        Assert.Equal(
            ["drillhole is required and must be text.", "Row 1: lithoFrom must be less than lithoTo."],
            body.Errors);
        Assert.Empty(repository.Calls);
    }

    [Fact]
    public async Task ReturnsEveryRowErrorIncludingLookupsAndOverlaps()
    {
        var repository = new FakeUploadDataRepository();
        var document = TestDocuments.Valid();
        var rows = document["rows"]!.AsArray();
        rows[0]!["lithoCode"] = "ZZZ";
        rows.Add(TestDocuments.Row("8", "12"));

        var response = await CreateClient(repository).PostAsync(Route, FileContent(document.ToJsonString()));

        var body = await AssertFailure(response, HttpStatusCode.BadRequest, "Invalid lithology data.");
        Assert.Equal(
            ["Row 1: lithoCode \"ZZZ\" is not a known code.",
             "Row 1: interval 5–10 overlaps row 2 (8–12).", "Row 2: interval 8–12 overlaps row 1 (5–10)."],
            body.Errors);
        Assert.Empty(repository.Calls);
    }

    [Fact]
    public async Task ReturnsTheProceduresRejectionAsARowError()
    {
        const string reason = "Row 3: lithoFrom 10 and lithoTo 10 duplicate another row.";
        var repository = new FakeUploadDataRepository
        {
            Failure = new UploadRejectedException(reason, SqlExceptionFactory.Create(51003, reason))
        };

        var response = await CreateClient(repository).PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        var body = await AssertFailure(response, HttpStatusCode.BadRequest, "Invalid lithology data.");
        Assert.Equal([reason], body.Errors);
    }

    [Fact]
    public async Task ReportsAnUploadHoldingTheHoleLockAs409()
    {
        var repository = new FakeUploadDataRepository
        {
            Failure = SqlExceptionFactory.Create(51008, "Drillhole GTZO_0001_1 is being uploaded by another session.")
        };

        var response = await CreateClient(repository).PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(response, HttpStatusCode.Conflict, "Another upload of this drillhole is still running.");
        Assert.DoesNotContain("another session", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task FailsWithoutUploadingWhenTheLookupListsCannotBeRead()
    {
        var repository = new FakeUploadDataRepository
        {
            LookupFailure = new InvalidOperationException("Login failed for user 'userAcquire'.")
        };

        var response = await CreateClient(repository).PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(response, HttpStatusCode.InternalServerError, "Database upload failed.");
        Assert.DoesNotContain("userAcquire", await response.Content.ReadAsStringAsync());
        Assert.Empty(repository.Calls);
    }

    [Fact]
    public async Task ReportsALookupPermissionDenialAs403()
    {
        var repository = new FakeUploadDataRepository
        {
            LookupFailure = SqlExceptionFactory.Create(
                229, "The SELECT permission was denied on the object 'QV_VS_LOOKUP_RO'.")
        };

        var response = await CreateClient(repository).PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(
            response,
            HttpStatusCode.Forbidden,
            @"BDOM\jsmith has no database permission to read the lookup lists. Contact the database administrator.");
        Assert.DoesNotContain("QV_VS_LOOKUP_RO", await response.Content.ReadAsStringAsync());
        Assert.Empty(repository.Calls);
    }

    [Fact]
    public async Task RejectsARequestWithoutAFile()
    {
        var content = new MultipartFormDataContent { { new StringContent("x"), "other" } };

        var response = await CreateClient(new FakeUploadDataRepository()).PostAsync(Route, content);

        await AssertFailure(response, HttpStatusCode.BadRequest, "No file was uploaded.");
    }

    [Fact]
    public async Task RejectsANonJsonFile()
    {
        var response = await CreateClient(new FakeUploadDataRepository())
            .PostAsync(Route, FileContent("{}", "upload.txt"));

        await AssertFailure(response, HttpStatusCode.BadRequest, "Only .json files are accepted.");
    }

    [Fact]
    public async Task RejectsAFileNameLongerThanTheFileNameParameter()
    {
        var response = await CreateClient(new FakeUploadDataRepository())
            .PostAsync(Route, FileContent("{}", new string('a', 46) + ".json"));

        await AssertFailure(response, HttpStatusCode.BadRequest, "File name must be 50 characters or fewer.");
    }

    [Fact]
    public async Task RejectsAFileOverTheConfiguredLimit()
    {
        var repository = new FakeUploadDataRepository();
        var client = CreateClient(repository, ("UploadData:MaxFileSizeBytes", "16"));

        var response = await client.PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(response, HttpStatusCode.RequestEntityTooLarge, "File exceeds the 0 MB limit.");
        Assert.Empty(repository.Calls);
    }

    [Fact]
    public async Task HidesStoredProcedureErrors()
    {
        var repository = new FakeUploadDataRepository
        {
            Failure = new InvalidOperationException("Login failed for user 'userAcquire'.")
        };

        var response = await CreateClient(repository).PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(response, HttpStatusCode.InternalServerError, "Database upload failed.");
        Assert.DoesNotContain("userAcquire", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task ReportsAPermissionDenialWithoutDatabaseDetails()
    {
        // The exact error reported by the running API.
        var repository = new FakeUploadDataRepository
        {
            Failure = SqlExceptionFactory.Create(
                229,
                "The INSERT permission was denied on the object 'CoreDescrData', database 'ACQMN01', schema 'MyApps'.")
        };

        var response = await CreateClient(repository).PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(
            response,
            HttpStatusCode.Forbidden,
            @"BDOM\jsmith has no database permission to upload data. Contact the database administrator.");
        var text = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("CoreDescrData", text);
        Assert.DoesNotContain("ACQMN01", text);
    }

    [Fact]
    public async Task ReportsOtherSqlErrorsAsAGenericFailure()
    {
        var repository = new FakeUploadDataRepository
        {
            Failure = SqlExceptionFactory.Create(2627, "Violation of PRIMARY KEY constraint 'PK_CoreDescrData'.")
        };

        var response = await CreateClient(repository).PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(response, HttpStatusCode.InternalServerError, "Database upload failed.");
    }

    [Fact]
    public async Task ReturnsASafeErrorWhenSqlServerIsUnavailable()
    {
        // The real repository against a port nothing listens on.
        var client = CreateClient(
            repository: null,
            ("ConnectionStrings:DefaultConnection",
             "Data Source=tcp:127.0.0.1,1;Initial Catalog=None;Integrated Security=True;Connect Timeout=2;TrustServerCertificate=True;"));

        var response = await client.PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(response, HttpStatusCode.InternalServerError, "Database upload failed.");
        Assert.DoesNotContain("127.0.0.1", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task RejectsAnAnonymousUploadWithoutCallingTheDatabase()
    {
        var repository = new FakeUploadDataRepository();
        var client = CreateClient(repository);
        client.DefaultRequestHeaders.Remove(TestAuthHandler.UserHeader);

        var response = await client.PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Empty(repository.Calls);
    }

    [Fact]
    public async Task SendsTheVerifiedWindowsUserNotANameFromTheRequest()
    {
        var repository = new FakeUploadDataRepository();
        var client = CreateClient(repository);
        client.DefaultRequestHeaders.Remove(TestAuthHandler.UserHeader);
        client.DefaultRequestHeaders.Add(TestAuthHandler.UserHeader, @"BDOM\adoe");
        var document = TestDocuments.Valid();
        document["created_by"] = @"BDOM\someoneelse";
        document["edited_by"] = @"BDOM\someoneelse";
        var content = FileContent(document.ToJsonString());
        content.Add(new StringContent(@"BDOM\someoneelse"), "usr");
        content.Add(new StringContent(@"BDOM\someoneelse"), "userName");

        var response = await client.PostAsync(Route, content);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(@"BDOM\adoe", Assert.Single(repository.Calls).UserName);
    }

    [Theory]
    [InlineData(@"BDOM\jsmith")]
    [InlineData(@" bdom\JSMITH ")]
    public async Task UploadsWhenThePagesUserMatchesTheVerifiedUser(string expectedUser)
    {
        var repository = new FakeUploadDataRepository();
        var content = FileContent(TestDocuments.Valid().ToJsonString());
        content.Add(new StringContent(expectedUser), "expectedUser");

        var response = await CreateClient(repository).PostAsync(Route, content);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        // usr is always the verified account, never the form value.
        Assert.Equal(@"BDOM\jsmith", Assert.Single(repository.Calls).UserName);
    }

    [Fact]
    public async Task RefusesTheUploadWhenThePagesUserDiffers()
    {
        var repository = new FakeUploadDataRepository();
        var content = FileContent(TestDocuments.Valid().ToJsonString());
        content.Add(new StringContent(@"BDOM\adoe"), "expectedUser");

        var response = await CreateClient(repository).PostAsync(Route, content);

        await AssertFailure(
            response,
            HttpStatusCode.Conflict,
            @"You are signed in as BDOM\jsmith, but this page shows BDOM\adoe. Reload the page and upload again.");
        Assert.Empty(repository.Calls);
    }

    [Fact]
    public async Task ReportsAUserSqlServerDoesNotAuthorizeAs403()
    {
        var repository = new FakeUploadDataRepository
        {
            Failure = new UploadNotAuthorizedException(@"BDOM\jsmith", new InvalidOperationException("51001"))
        };

        var response = await CreateClient(repository).PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(
            response,
            HttpStatusCode.Forbidden,
            @"BDOM\jsmith is not authorized to upload data. Contact the database administrator.");
    }

    [Fact]
    public async Task RejectsAWindowsUserLongerThanTheUserParameter()
    {
        var repository = new FakeUploadDataRepository();
        var client = CreateClient(repository);
        client.DefaultRequestHeaders.Remove(TestAuthHandler.UserHeader);
        client.DefaultRequestHeaders.Add(TestAuthHandler.UserHeader, "BDOM\\" + new string('a', 46));

        var response = await client.PostAsync(Route, FileContent(TestDocuments.Valid().ToJsonString()));

        await AssertFailure(response, HttpStatusCode.BadRequest, "Windows user name must be 50 characters or fewer.");
        Assert.Empty(repository.Calls);
    }

    // A null repository keeps the real UploadDataRepository. The client is
    // signed in as BDOM\jsmith.
    private HttpClient CreateClient(
        FakeUploadDataRepository? repository,
        params (string Key, string Value)[] settings)
    {
        var client = _factory
            .WithWebHostBuilder(builder =>
            {
                foreach (var (key, value) in settings)
                {
                    builder.UseSetting(key, value);
                }

                if (repository is not null)
                {
                    builder.ConfigureTestServices(services =>
                    {
                        services.AddSingleton<IUploadDataRepository>(repository);
                        services.AddSingleton<ITableConstantsRepository>(
                            new FakeTableConstantsRepository(repository.LookupFailure));
                    });
                }
            })
            .CreateClient();

        client.DefaultRequestHeaders.Add(TestAuthHandler.UserHeader, @"BDOM\jsmith");
        return client;
    }

    private static MultipartFormDataContent FileContent(string json, string fileName = "upload.json")
    {
        var file = new ByteArrayContent(Encoding.UTF8.GetBytes(json));
        file.Headers.ContentType = new MediaTypeHeaderValue("application/json");

        return new MultipartFormDataContent { { file, "file", fileName } };
    }

    private static async Task<UploadDataResponse> AssertFailure(
        HttpResponseMessage response,
        HttpStatusCode statusCode,
        string message)
    {
        Assert.Equal(statusCode, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<UploadDataResponse>();
        Assert.False(body!.Success);
        Assert.Equal(message, body.Message);
        return body;
    }

    private sealed class FakeUploadDataRepository : IUploadDataRepository
    {
        public List<UploadDataRequest> Calls { get; } = [];

        public Exception? Failure { get; init; }

        // Thrown by the lookup lists read before validation.
        public Exception? LookupFailure { get; init; }

        public Task UploadAsync(UploadDataRequest request, CancellationToken cancellationToken = default)
        {
            Calls.Add(request);
            return Failure is null ? Task.CompletedTask : Task.FromException(Failure);
        }
    }

    private sealed class FakeTableConstantsRepository(Exception? failure) : ITableConstantsRepository
    {
        public Task<TableConstantsResponse> GetAllAsync(CancellationToken cancellationToken = default) =>
            failure is null
                ? Task.FromResult(TestDocuments.LookupLists())
                : Task.FromException<TableConstantsResponse>(failure);
    }
}
