package com.krikbuzz.live;

import org.springframework.boot.SpringApplication;

public class TestKrikbuzzLiveApplication {

	public static void main(String[] args) {
		SpringApplication.from(KrikbuzzLiveApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
