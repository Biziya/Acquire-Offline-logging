using System.Net;
using Microsoft.AspNetCore.Hosting;

namespace BackendApi.Tests;

/// <summary>
/// Swagger (the API description and its test page) is for developers. On the
/// server (IIS runs as Production) it would list every endpoint to anyone who
/// can reach the site, before any AD group check, so it is served only in
/// Development.
/// </summary>
public sealed class SwaggerTests
{
    private static HttpClient ClientFor(string environment) =>
        new ApiFactory()
            .WithWebHostBuilder(builder => builder.UseEnvironment(environment))
            .CreateClient();

    [Theory]
    [InlineData("/swagger/v1/swagger.json")]
    [InlineData("/swagger/index.html")]
    public async Task IsServedInDevelopment(string path)
    {
        using var response = await ClientFor("Development").GetAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [InlineData("Production", "/swagger/v1/swagger.json")]
    [InlineData("Production", "/swagger/index.html")]
    [InlineData("Staging", "/swagger/v1/swagger.json")]
    public async Task IsNotServedOutsideDevelopment(string environment, string path)
    {
        using var response = await ClientFor(environment).GetAsync(path);

        Assert.NotEqual(HttpStatusCode.OK, response.StatusCode);
    }
}
