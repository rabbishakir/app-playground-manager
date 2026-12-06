package com.example.qa;

import java.net.URL;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeOptions;
import org.openqa.selenium.remote.RemoteWebDriver;
import org.testng.Assert;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

public class HomePageTest {

    private WebDriver driver;

    @BeforeClass
    public void setUp() throws Exception {
        ChromeOptions options = new ChromeOptions();
        options.addArguments("--headless=new", "--no-sandbox", "--disable-dev-shm-usage");
        String hub = System.getenv().getOrDefault("SELENIUM_URL", "http://localhost:4444");
        driver = new RemoteWebDriver(new URL(hub), options);
    }

    @Test
    public void titleIsExampleDomain() {
        driver.get("https://example.com");
        Assert.assertEquals(driver.getTitle(), "Example Domain");
    }

    @Test
    public void headingIsVisible() {
        driver.get("https://example.com");
        Assert.assertTrue(driver.findElement(org.openqa.selenium.By.tagName("h1")).isDisplayed());
    }

    @AfterClass(alwaysRun = true)
    public void tearDown() {
        if (driver != null) driver.quit();
    }
}
